import { afterEach, describe, expect, it, vi } from "vitest";
import { createBrowserStt, mapRecognitionError } from "@/lib/voice/browserStt";
import { prepareForSpeech } from "@/lib/voice/speechText";
import { detectVoiceSupport } from "@/lib/voice/support";
import { DEFAULT_PREFS, clampSpeed, parsePrefs } from "@/lib/voice/prefs";
import { isEcho, isMeaningful, looksIncomplete, mergeFinal } from "@/lib/voice/utterance";
import type { SttEvents } from "@/lib/voice/types";

/** The shape of the browser's recognizer, driven by hand. */
class FakeRecognition {
  static last: FakeRecognition;
  continuous = false;
  interimResults = false;
  lang = "";
  onstart: (() => void) | null = null;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onend: (() => void) | null = null;
  started = 0;
  aborted = 0;
  stopped = 0;
  constructor() {
    FakeRecognition.last = this;
  }
  start() {
    this.started++;
    this.onstart?.();
  }
  stop() {
    this.stopped++;
  }
  abort() {
    this.aborted++;
  }
  /** results: [text, isFinal][] */
  emit(results: [string, boolean][], resultIndex = 0) {
    const list = results.map(([t, f]) => Object.assign([{ transcript: t, confidence: 1 }], { isFinal: f }));
    this.onresult?.({ resultIndex, results: list });
  }
}

function make() {
  const log: string[] = [];
  const events: SttEvents = {
    onStart: () => log.push("start"),
    onInterim: (t) => log.push(`interim:${t}`),
    onFinal: (t, id) => log.push(`final:${id}:${t}`),
    onEnd: () => log.push("end"),
    onError: (e) => log.push(`error:${e.code}`),
  };
  const p = createBrowserStt(events, { lang: "en-US" }, FakeRecognition as unknown as new () => SpeechRecognition);
  return { p, log };
}

describe("the browser recognizer provider", () => {
  it("is set up for streaming, with interim text", () => {
    const { p } = make();
    p.start();
    expect(FakeRecognition.last.continuous).toBe(true);
    expect(FakeRecognition.last.interimResults).toBe(true);
    expect(FakeRecognition.last.lang).toBe("en-US");
  });

  it("separates finished phrases from the one still being worked out", () => {
    const { p, log } = make();
    p.start();
    FakeRecognition.last.emit([["hello there", true], ["how are", false]]);
    expect(log).toEqual(["start", "final:1:0:hello there", "interim:how are"]);
  });

  it("reports each finished phrase once, even if the browser repeats the event", () => {
    const { p, log } = make();
    p.start();
    FakeRecognition.last.emit([["one", true]]);
    FakeRecognition.last.emit([["one", true]]);
    FakeRecognition.last.emit([["one", true], ["two", true]]);
    expect(log.filter((l) => l.startsWith("final"))).toEqual(["final:1:0:one", "final:1:1:two"]);
  });

  it("gives each new run its own phrase ids, because result numbering restarts", () => {
    const { p, log } = make();
    p.start();
    FakeRecognition.last.emit([["one", true]]);
    FakeRecognition.last.onend?.();
    p.start();
    FakeRecognition.last.emit([["again", true]]);
    expect(log.filter((l) => l.startsWith("final"))).toEqual(["final:1:0:one", "final:2:0:again"]);
  });

  it("start() while listening does not start twice", () => {
    const { p } = make();
    p.start();
    p.start();
    expect(FakeRecognition.last.started).toBe(1);
  });

  it("emits nothing after dispose and aborts the recognizer", () => {
    const { p, log } = make();
    p.start();
    const rec = FakeRecognition.last;
    p.dispose();
    rec.onresult?.({ resultIndex: 0, results: [] });
    rec.onend?.();
    expect(rec.aborted).toBe(1);
    expect(log).toEqual(["start"]);
  });

  it("reports an unsupported browser instead of throwing", () => {
    const log: string[] = [];
    const p = createBrowserStt({ onStart() {}, onInterim() {}, onFinal() {}, onEnd() {}, onError: (e) => log.push(e.code) }, { lang: "en-US" }, null);
    p.start();
    expect(log).toEqual(["unsupported"]);
  });

  it("maps the browser's error names", () => {
    expect(mapRecognitionError("not-allowed")).toBe("not-allowed");
    expect(mapRecognitionError("service-not-allowed")).toBe("not-allowed");
    expect(mapRecognitionError("audio-capture")).toBe("no-device");
    expect(mapRecognitionError("network")).toBe("network");
    expect(mapRecognitionError("no-speech")).toBe("no-speech");
    expect(mapRecognitionError("aborted")).toBe("aborted");
    expect(mapRecognitionError("something-new")).toBe("unknown");
  });
});

describe("utterance rules", () => {
  it("fillers are not answers, short real words are", () => {
    for (const t of ["um", "Uh...", "hmm", "um uh", ""]) expect(isMeaningful(t)).toBe(false);
    for (const t of ["yes", "no", "ok", "7", "I don't know"]) expect(isMeaningful(t)).toBe(true);
  });
  it("recognises a thought that is not finished", () => {
    for (const t of ["I would use a set because", "first I sort and", "it takes O of n, ", "so then um"]) expect(looksIncomplete(t)).toBe(true);
    for (const t of ["I would use a set.", "That is linear time", ""]) expect(looksIncomplete(t)).toBe(false);
  });
  it("merges repeated and overlapping phrases", () => {
    expect(mergeFinal("", "hello").text).toBe("hello");
    expect(mergeFinal("use a map", "use a map").added).toBe(false);
    expect(mergeFinal("first I sort the list", "I sort the list").added).toBe(false);
    expect(mergeFinal("use a map", "use a map to store pairs").text).toBe("use a map to store pairs");
    expect(mergeFinal("use a map to store", "to store each pair").text).toBe("use a map to store each pair");
    expect(mergeFinal("use a map", "then loop").text).toBe("use a map then loop");
  });
  it("recognises the interviewer's own words, but never a short answer", () => {
    const lines = ["How would you find two numbers that add up to the target?"];
    expect(isEcho("find two numbers that add up to the target", lines)).toBe(true);
    expect(isEcho("yes", lines)).toBe(false);
    expect(isEcho("I would use a hash map to look up the complement", lines)).toBe(false);
  });
});

describe("making text sound like speech", () => {
  const cases: [string, string][] = [
    ["That's O(n log n) time.", "That's O of n log n time."],
    ["It is O(1) space.", "It is O of one space."],
    ["The nested loops are O(n^2).", "The nested loops are O of n squared."],
    ["7/7 tests passed.", "seven of seven tests passed."],
    ["Try calling two_sum with an empty list.", "Try calling two sum with an empty list."],
    ["Use a dict, e.g. a counter.", "Use a dict, for example a counter."],
    ["Check `nums` first.", "Check nums first."],
    ["**Why** that one?", "Why that one?"],
  ];
  it.each(cases)("%s", (input, expected) => expect(prepareForSpeech(input)).toBe(expected));
  it("does not read code blocks aloud", () => {
    const out = prepareForSpeech("Look at this:\n```py\nreturn seen[x]\n```\nWhat happens?");
    expect(out).not.toMatch(/return|seen/);
    expect(out).toMatch(/code on your screen/);
  });
  it("never returns empty for a normal sentence and keeps its words", () => {
    expect(prepareForSpeech("Walk me through your approach.")).toBe("Walk me through your approach.");
  });
});

describe("what this browser can do", () => {
  const chrome = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
  const edge = chrome + " Edg/130.0.0.0";
  const safari = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
  const ios = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
  const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
  const opera = chrome + " OPR/115.0.0.0";
  const env = (userAgent: string, hasRecognition = true) => detectVoiceSupport({ userAgent, hasRecognition, hasSynthesis: true, touch: false });

  it("offers hands-free only on desktop Chrome and Edge", () => {
    expect(env(chrome).continuousReliable).toBe(true);
    expect(env(edge).continuousReliable).toBe(true);
    for (const ua of [safari, ios, android, opera]) {
      const s = env(ua);
      expect(s.continuousReliable).toBe(false);
      expect(s.continuousReason).toMatch(/push-to-talk|Chrome and Edge/);
    }
  });
  it("says so plainly when there is no recognizer at all (Firefox)", () => {
    const s = env("Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0", false);
    expect(s.recognition).toBe(false);
    expect(s.continuousReliable).toBe(false);
  });
  it("treats an iPad that claims to be a Mac as mobile", () => {
    expect(detectVoiceSupport({ userAgent: safari, hasRecognition: true, hasSynthesis: true, touch: true }).continuousReliable).toBe(false);
  });
});

describe("voice preferences", () => {
  it("keeps the speed in a sensible range", () => {
    expect(clampSpeed(0.1)).toBe(0.7);
    expect(clampSpeed(9)).toBe(1.5);
    expect(clampSpeed(1.23)).toBe(1.25);
    expect(clampSpeed("fast")).toBe(1);
    expect(clampSpeed(NaN)).toBe(1);
  });
  it("is hands-free unless the person chose push-to-talk, and survives stored garbage", () => {
    expect(DEFAULT_PREFS).toEqual({ speed: 1, mode: "continuous" });
    expect(parsePrefs("{nope")).toEqual({ speed: 1, mode: "continuous" });
    expect(parsePrefs(null)).toEqual({ speed: 1, mode: "continuous" });
    expect(parsePrefs('{"speed":1.2}')).toEqual({ speed: 1.2, mode: "continuous" });
    expect(parsePrefs('{"speed":1.2,"mode":"continuous"}')).toEqual({ speed: 1.2, mode: "continuous" });
    expect(parsePrefs('{"speed":1.2,"mode":"push"}')).toEqual({ speed: 1.2, mode: "push" });
    expect(parsePrefs('{"speed":99,"mode":"zzz"}')).toEqual({ speed: 1.5, mode: "continuous" });
  });
});

describe("stored voice preferences", () => {
  const OLD = "codrill:voice-prefs";
  const NEW = "codrill:voice-prefs:v2";
  /** A fresh copy of the store, as after a page load, over a fake localStorage. */
  async function visit(data: Record<string, string>) {
    vi.resetModules();
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v), removeItem: (k: string) => void delete data[k] });
    return import("@/lib/voice/prefs");
  }
  afterEach(() => vi.unstubAllGlobals());

  it("a new visitor is hands-free", async () => {
    const m = await visit({});
    expect(m.getVoicePrefs()).toEqual({ speed: 1, mode: "continuous" });
  });
  it("someone who only ever moved the speed slider (the old stored push) is moved to hands-free, and keeps their speed", async () => {
    const m = await visit({ [OLD]: '{"speed":1.2,"mode":"push"}' });
    expect(m.getVoicePrefs()).toEqual({ speed: 1.2, mode: "continuous" });
  });
  it("changing the speed does not fix the mode", async () => {
    const data: Record<string, string> = {};
    let m = await visit(data);
    m.setVoicePrefs({ speed: 1.1 });
    expect(JSON.parse(data[NEW])).toEqual({ speed: 1.1 });
    m = await visit(data);
    expect(m.getVoicePrefs()).toEqual({ speed: 1.1, mode: "continuous" });
  });
  it("an explicit choice of push-to-talk is remembered, including when the speed changes later", async () => {
    const data: Record<string, string> = {};
    let m = await visit(data);
    m.setVoicePrefs({ mode: "push" });
    m = await visit(data);
    expect(m.getVoicePrefs().mode).toBe("push");
    m.setVoicePrefs({ speed: 0.9 });
    m = await visit(data);
    expect(m.getVoicePrefs()).toEqual({ speed: 0.9, mode: "push" });
    m.setVoicePrefs({ mode: "continuous" });
    m = await visit(data);
    expect(m.getVoicePrefs().mode).toBe("continuous");
  });
  it("storage that throws or holds nonsense falls back to the default", async () => {
    const m = await visit({ [NEW]: "{nope" });
    expect(m.getVoicePrefs()).toEqual({ speed: 1, mode: "continuous" });
  });
});
