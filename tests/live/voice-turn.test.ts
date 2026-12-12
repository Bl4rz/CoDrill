import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ECHO_WINDOW_MS, FLUSH_MS, LATCH_IDLE_MS, TAIL_MS, TAP_MS, TurnController, type TurnDeps } from "@/lib/voice/turnController";
import type { SttEvents, SttProvider } from "@/lib/voice/types";

/** A recognizer we can drive by hand, recording what the controller asks of it. */
function rig(silence = 2000) {
  const calls: string[] = [];
  const sent: string[] = [];
  let ev!: SttEvents;
  let listening = false;
  let created = 0;
  let disposed = false;
  const provider: SttProvider = {
    id: "fake",
    start() {
      calls.push("start");
      if (!listening) {
        listening = true;
        ev.onStart();
      }
    },
    stop() {
      calls.push("stop");
    },
    abort() {
      calls.push("abort");
      listening = false;
    },
    dispose() {
      calls.push("dispose");
      disposed = true;
    },
  };
  let cancelled = 0;
  const deps: TurnDeps = {
    createStt(events) {
      created++;
      ev = events;
      return provider;
    },
    submit: (t) => sent.push(t),
    cancelSpeech: () => void cancelled++,
    silenceMs: () => silence,
  };
  const c = new TurnController(deps);
  c.setSupported(true);
  let finalId = 0;
  return {
    c,
    calls,
    sent,
    get cancelled() {
      return cancelled;
    },
    get created() {
      return created;
    },
    get disposed() {
      return disposed;
    },
    get listening() {
      return listening;
    },
    interim: (t: string) => ev.onInterim(t),
    final: (t: string, id?: string) => ev.onFinal(t, id ?? `r:${finalId++}`),
    end: () => {
      listening = false;
      ev.onEnd();
    },
    error: (code: Parameters<SttEvents["onError"]>[0]["code"]) => ev.onError({ code }),
    count: (name: string) => calls.filter((x) => x === name).length,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const hold = (r: ReturnType<typeof rig>, ms = 1200) => {
  r.c.pressTalk();
  vi.advanceTimersByTime(ms);
};

describe("push-to-talk", () => {
  it("shows what is being heard, and sends only finished phrases when the key is released", () => {
    const r = rig();
    r.c.setMic(true);
    expect(r.listening).toBe(false); // the microphone is not open until the key is pressed
    hold(r, 100);
    expect(r.c.getView().phase).toBe("listening");
    r.interim("I would use a hash");
    expect(r.c.getView().interim).toBe("I would use a hash");
    expect(r.c.getView().phase).toBe("hearing");
    r.final("I would use a hash map.");
    r.interim("then loop once");
    vi.advanceTimersByTime(1500);
    r.c.releaseTalk();
    expect(r.calls).toContain("stop"); // a graceful stop, so the recognizer can finish the phrase
    r.final("then loop once over the list.");
    r.end();
    expect(r.sent).toEqual(["I would use a hash map. then loop once over the list."]);
    expect(r.c.getView().phase).toBe("idle");
  });

  it("when the person releases, an unfinished phrase is used: they have said they are done", () => {
    const r = rig();
    r.c.setMic(true);
    hold(r, 1500);
    r.interim("so the complexity is linear");
    r.c.releaseTalk();
    r.end(); // the recognizer ended without ever finalising it
    expect(r.sent).toEqual(["so the complexity is linear"]);
  });

  it("if the recognizer does not wind down, it is closed after a moment and nothing it says later leaks into the next answer", () => {
    const r = rig();
    r.c.setMic(true);
    hold(r, 1500);
    r.final("first answer");
    r.c.releaseTalk();
    vi.advanceTimersByTime(FLUSH_MS + 10);
    expect(r.sent).toEqual(["first answer"]);
    expect(r.count("abort")).toBeGreaterThan(0);
    r.final("late straggler"); // arrives before the recognizer reports it has ended
    r.end();
    expect(r.sent).toEqual(["first answer"]);
    hold(r, 1500);
    r.final("second answer");
    r.c.releaseTalk();
    r.end();
    expect(r.sent).toEqual(["first answer", "second answer"]);
  });

  it("a quick tap latches listening on, a second tap finishes it", () => {
    const r = rig();
    r.c.setMic(true);
    r.c.pressTalk();
    vi.advanceTimersByTime(TAP_MS - 100);
    r.c.releaseTalk();
    expect(r.c.getView().talking).toBe(true);
    vi.advanceTimersByTime(3000);
    r.final("tapped answer");
    r.c.pressTalk(); // second tap
    expect(r.c.getView().talking).toBe(false);
    r.end();
    expect(r.sent).toEqual(["tapped answer"]);
  });

  it("a latched turn that hears nothing ends itself and says so, sending nothing", () => {
    const r = rig();
    r.c.setMic(true);
    r.c.pressTalk();
    vi.advanceTimersByTime(100);
    r.c.releaseTalk();
    vi.advanceTimersByTime(LATCH_IDLE_MS + 10);
    r.end();
    expect(r.sent).toEqual([]);
    expect(r.c.getView().talking).toBe(false);
    expect(r.c.getView().notice?.text).toMatch(/didn't catch|didn't hear/);
  });

  it("silence or a cough is not an answer", () => {
    const r = rig();
    r.c.setMic(true);
    hold(r, 1500);
    r.final("um");
    r.c.releaseTalk();
    r.end();
    expect(r.sent).toEqual([]);
    expect(r.c.getView().notice?.kind).toBe("info");
  });

  it("asks you to turn the microphone on instead of failing silently", () => {
    const r = rig();
    r.c.pressTalk();
    expect(r.c.getView().notice?.text).toMatch(/Turn your microphone on/);
    expect(r.created).toBe(0);
  });
});

describe("hands-free turn-taking", () => {
  const talk = (r: ReturnType<typeof rig>) => {
    r.c.setMode("continuous");
    r.c.setMic(true);
  };

  it("listens straight away and sends one answer after a real pause, never an unfinished phrase", () => {
    const r = rig(2000);
    talk(r);
    expect(r.c.getView().phase).toBe("listening");
    r.interim("I'd start with a diction");
    expect(r.sent).toEqual([]);
    vi.advanceTimersByTime(5000); // only unfinished speech: never sent, however long it sits
    expect(r.sent).toEqual([]);
    r.interim("I'd start with a dictionary");
    r.final("I'd start with a dictionary.");
    vi.advanceTimersByTime(1900);
    expect(r.sent).toEqual([]); // still inside the pause
    vi.advanceTimersByTime(200);
    expect(r.sent).toEqual(["I'd start with a dictionary."]);
  });

  it("keeps the answer open while the person is still talking, and joins phrases into one answer", () => {
    const r = rig(2000);
    talk(r);
    r.final("First I sort the list.");
    vi.advanceTimersByTime(1500);
    r.interim("then");
    vi.advanceTimersByTime(1500); // 3s since the first phrase, but speech resumed
    r.final("then I walk two pointers inwards.");
    vi.advanceTimersByTime(2100);
    expect(r.sent).toEqual(["First I sort the list. then I walk two pointers inwards."]);
  });

  it("waits longer when the last word shows the thought is not finished", () => {
    const r = rig(2000);
    talk(r);
    r.final("I would use a set because");
    vi.advanceTimersByTime(2500);
    expect(r.sent).toEqual([]); // 2s would have sent a complete sentence; this one is mid-thought
    vi.advanceTimersByTime(1000);
    expect(r.sent).toEqual(["I would use a set because"]);
  });

  it("uses a longer wait in a phase that needs thinking time", () => {
    const r = rig(3500);
    talk(r);
    r.final("It is linear.");
    vi.advanceTimersByTime(3400);
    expect(r.sent).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(r.sent).toEqual(["It is linear."]);
  });

  it("restarts listening when the browser ends it on its own, but not in a tight loop", () => {
    const r = rig();
    talk(r);
    expect(r.count("start")).toBe(1);
    r.end();
    vi.advanceTimersByTime(300);
    expect(r.count("start")).toBe(2);
    // The recognizer dies again and again without ever hearing anything: stop trying, and say so.
    for (let i = 0; i < 8; i++) {
      r.end();
      vi.advanceTimersByTime(2000);
    }
    expect(r.c.getView().available).toBe(false);
    expect(r.c.getView().unavailableReason).toMatch(/keeps stopping/);
    expect(r.count("start")).toBeLessThan(9);
  });

  it("the button sends what has been said without waiting for the pause", () => {
    const r = rig();
    talk(r);
    r.final("That's my answer.");
    r.c.pressTalk();
    expect(r.sent).toEqual(["That's my answer."]);
  });

  it("switching to push-to-talk sends what was already said and stops listening", () => {
    const r = rig();
    talk(r);
    r.final("A finished thought.");
    r.c.setMode("push");
    expect(r.sent).toEqual(["A finished thought."]);
    expect(r.c.getView().phase).toBe("idle");
    expect(r.count("abort")).toBeGreaterThan(0);
  });
});

describe("duplicates", () => {
  it("ignores the same result delivered twice", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.final("Use a hash map.", "0:0");
    r.final("Use a hash map.", "0:0");
    vi.advanceTimersByTime(2500);
    expect(r.sent).toEqual(["Use a hash map."]);
  });

  it("does not repeat a phrase that comes again under a new id, or extends with the same start", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.final("Use a hash map", "0:0");
    r.final("Use a hash map", "1:0"); // browser restarted and replayed it
    r.final("Use a hash map to store", "1:1"); // replayed with more words
    r.final("to store each number.", "1:2");
    vi.advanceTimersByTime(2500);
    expect(r.sent).toEqual(["Use a hash map to store each number."]);
  });
});

describe("not hearing itself", () => {
  const speakingRig = () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.c.interviewerLine("How would you find two numbers that add up to the target?", true);
    r.c.ttsStarted();
    return r;
  };

  it("stops listening while the interviewer talks, and ignores anything that still arrives", () => {
    const r = speakingRig();
    expect(r.c.getView().phase).toBe("speaking");
    expect(r.count("abort")).toBeGreaterThan(0);
    r.interim("how would you find two numbers");
    r.final("how would you find two numbers that add up");
    vi.advanceTimersByTime(5000);
    expect(r.sent).toEqual([]);
    expect(r.c.getView().interim).toBe("");
  });

  it("stays closed for a moment after the interviewer stops, then listens again", () => {
    const r = speakingRig();
    const starts = r.count("start");
    r.c.ttsEnded();
    vi.advanceTimersByTime(TAIL_MS - 100);
    expect(r.count("start")).toBe(starts);
    r.final("tail of the echo");
    expect(r.c.getView().pending).toBe("");
    vi.advanceTimersByTime(300);
    expect(r.count("start")).toBe(starts + 1);
  });

  it("drops a phrase that is the interviewer's own words coming back, but keeps real answers", () => {
    const r = speakingRig();
    r.c.ttsEnded();
    vi.advanceTimersByTime(TAIL_MS + 100);
    r.final("find two numbers that add up to the target");
    expect(r.c.getView().pending).toBe("");
    r.final("yes");
    expect(r.c.getView().pending).toBe("yes");
    vi.advanceTimersByTime(2500);
    expect(r.sent).toEqual(["yes"]);
  });

  it("after the echo window, repeating the question back is a normal answer", () => {
    const r = speakingRig();
    r.c.ttsEnded();
    vi.advanceTimersByTime(ECHO_WINDOW_MS + 500);
    r.final("so I find two numbers that add up to the target");
    vi.advanceTimersByTime(2500);
    expect(r.sent).toEqual(["so I find two numbers that add up to the target"]);
  });

  it("if speech was expected but never started, it stops waiting instead of staying deaf", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.c.interviewerLine("Hello there.", true); // the voice fails to start
    expect(r.c.getView().phase).toBe("speaking");
    vi.advanceTimersByTime(9000);
    expect(r.c.getView().phase).toBe("listening");
  });

  it("does not wait for speech that will not happen (voice off)", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.c.interviewerLine("Hello there.", false);
    expect(r.c.getView().phase).toBe("listening");
  });
});

describe("push-to-talk right after the interviewer stops", () => {
  it("opens the microphone at once, so the first words of a deliberate answer are not lost", () => {
    const r = rig();
    r.c.setMic(true);
    r.c.interviewerLine("What is the complexity?", true);
    r.c.ttsStarted();
    r.c.ttsEnded();
    r.c.pressTalk(); // 0 ms after the voice stopped
    expect(r.c.getView().phase).toBe("listening");
    vi.advanceTimersByTime(800);
    r.final("It is linear.");
    r.c.releaseTalk();
    r.end();
    expect(r.sent).toEqual(["It is linear."]);
  });
});

describe("interruption", () => {
  it("cuts the interviewer off and listens", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.c.interviewerLine("A long question that goes on.", true);
    r.c.ttsStarted();
    r.c.interrupt();
    expect(r.cancelled).toBe(1);
    expect(r.c.getView().speaking).toBe(false);
    vi.advanceTimersByTime(300);
    expect(r.c.getView().phase).toBe("listening");
  });

  it("pressing push-to-talk while the interviewer speaks stops them and starts listening", () => {
    const r = rig();
    r.c.setMic(true);
    r.c.interviewerLine("Here is a long explanation.", true);
    r.c.ttsStarted();
    r.c.pressTalk();
    expect(r.cancelled).toBe(1);
    vi.advanceTimersByTime(300);
    expect(r.c.getView().phase).toBe("listening");
    r.final("I have a question");
    r.c.releaseTalk();
    r.end();
    expect(r.sent).toEqual(["I have a question"]);
  });

  it("typing an answer stops the interviewer too, and interrupting when silent does nothing", () => {
    const r = rig();
    r.c.setMic(true);
    r.c.interrupt();
    expect(r.cancelled).toBe(0);
    r.c.interviewerLine("Go on.", true);
    r.c.ttsStarted();
    r.c.typed();
    expect(r.cancelled).toBe(1);
  });

  it("the interviewer knows not to talk over someone who is mid-answer", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    expect(r.c.candidateBusy()).toBe(false);
    r.interim("I think");
    expect(r.c.candidateBusy()).toBe(true);
  });
});

describe("mute", () => {
  it("muting stops the recognizer and throws away what was not sent", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.final("An answer I changed my mind about.");
    r.c.setMic(false);
    expect(r.c.getView().notice?.text).toMatch(/not sent/);
    vi.advanceTimersByTime(10_000);
    expect(r.sent).toEqual([]);
    expect(r.c.getView().phase).toBe("muted");
    r.final("heard after muting");
    vi.advanceTimersByTime(10_000);
    expect(r.sent).toEqual([]);
  });

  it("unmuting starts again", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.c.setMic(false);
    r.c.setMic(true);
    expect(r.c.getView().phase).toBe("listening");
  });
});

describe("when voice cannot work", () => {
  it("a blocked microphone says how to fix it, stays usable by typing, and can be retried", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.error("not-allowed");
    const v = r.c.getView();
    expect(v.available).toBe(false);
    expect(v.phase).toBe("unavailable");
    expect(v.unavailableReason).toMatch(/blocking the microphone/);
    expect(v.unavailableReason).toMatch(/typing in the chat/);
    // turning the microphone off and on again is the retry
    r.c.setMic(false);
    r.c.setMic(true);
    expect(r.c.getView().available).toBe(true);
  });

  it("keeps a complete phrase that was already heard when it fails", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.final("This part was heard clearly.");
    r.error("network");
    r.error("network");
    expect(r.sent).toEqual(["This part was heard clearly."]);
    expect(r.c.getView().available).toBe(false);
  });

  it("one network blip is retried, two in a row is an outage", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.error("network");
    expect(r.c.getView().available).toBe(true);
    expect(r.c.getView().notice?.kind).toBe("info");
    r.error("network");
    expect(r.c.getView().available).toBe(false);
  });

  it("silence from the recognizer is normal, not an error", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.error("no-speech");
    r.end();
    vi.advanceTimersByTime(400);
    expect(r.c.getView().available).toBe(true);
    expect(r.c.getView().notice).toBeNull();
    expect(r.count("start")).toBe(2);
  });

  it("no microphone device is reported plainly", () => {
    const r = rig();
    r.c.setMic(true);
    hold(r, 10);
    r.error("no-device");
    expect(r.c.getView().unavailableReason).toMatch(/No microphone was found/);
  });

  it("a microphone that is unplugged mid-interview is reported and the interview carries on by typing", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.interim("half a sentence");
    r.c.deviceLost();
    const v = r.c.getView();
    expect(v.micOn).toBe(false);
    expect(v.phase).toBe("muted");
    expect(v.notice?.text).toMatch(/disconnected/);
    expect(v.notice?.text).toMatch(/typing/);
    vi.advanceTimersByTime(10_000);
    expect(r.sent).toEqual([]);
  });

  it("an unsupported browser never opens a microphone, and says to type", () => {
    const r = rig();
    r.c.setSupported(false);
    r.c.setMic(true);
    r.c.pressTalk();
    expect(r.created).toBe(0);
    expect(r.c.getView().phase).toBe("unsupported");
    expect(r.c.getView().unavailableReason).toMatch(/can't turn speech into text/);
  });
});

describe("ending the session", () => {
  it("stops listening, forgets what was not sent, and ignores anything that arrives afterwards", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.final("An answer in progress.");
    r.c.dispose();
    vi.advanceTimersByTime(20_000);
    expect(r.sent).toEqual([]);
    expect(r.disposed).toBe(true);
    r.final("too late");
    r.interim("too late");
    r.c.pressTalk();
    r.c.interviewerLine("ignored", true);
    vi.advanceTimersByTime(20_000);
    expect(r.sent).toEqual([]);
    expect(r.count("start")).toBe(1);
  });

  it("disposing twice is harmless and leaves no timers behind", () => {
    const r = rig();
    r.c.setMode("continuous");
    r.c.setMic(true);
    r.c.interviewerLine("Speaking.", true);
    r.c.dispose();
    r.c.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });
});

it("tells listeners only when something changed", () => {
  const r = rig();
  const seen: string[] = [];
  r.c.subscribe(() => seen.push(r.c.getView().phase));
  r.c.setMic(true);
  r.c.setMic(true);
  expect(seen).toEqual(["idle"]);
});
