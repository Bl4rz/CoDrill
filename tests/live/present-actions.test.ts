import { describe, expect, it } from "vitest";
import { describePresent, parsePresent, resolveVisual, isPresentAction } from "@/lib/live/present/actions";
import { checkPresent, presentAllowance, studyListForProblem, topicsForProblem, NOTHING, type PresentContext } from "@/lib/live/present/policy";
import { RESOURCES, availableResources, embedUrl, getAvailableResource, TOPICS, TOPIC_LABEL } from "@/lib/live/present/resources";
import { CODE_EXAMPLES } from "@/lib/live/present/codeExamples";
import { VISUAL_IDS, VISUALS, PLANNED_VISUAL_TOPICS } from "@/lib/live/engine/visuals";
import { PROBLEMS } from "@/lib/live/problems";
import { RUBRICS } from "@/lib/live/engine/rubrics";

const ok = (raw: unknown) => {
  const r = parsePresent(raw);
  if (!r.ok) throw new Error(`expected ok, got ${r.reason}`);
  return r;
};

describe("parsePresent: only registry items and bounded numbers get through", () => {
  it("accepts each kind, including the flat shape with nulls that models produce", () => {
    expect(ok({ kind: "workspace", view: "whiteboard", id: null, params: null }).action).toEqual({ kind: "workspace", view: "whiteboard" });
    expect(ok({ kind: "visual", id: "binary-search", view: null }).action.kind).toBe("visual");
    expect(ok({ kind: "video", id: "video-binary-search-intro" }).action).toEqual({ kind: "video", id: "video-binary-search-intro" });
    expect(ok({ kind: "image", id: "image-hash-buckets" }).action.kind).toBe("image");
    expect(ok({ kind: "code_example", id: "binary-search-python" }).action.kind).toBe("code_example");
    expect(ok({ kind: "close" }).action).toEqual({ kind: "close" });
  });
  it("rejects a video or image that is not in the registry, however it is spelled", () => {
    for (const id of ["video-made-up", "dQw4w9WgXcQ", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "../../etc/passwd", "video-binary-search-intro ", "VIDEO-BINARY-SEARCH-INTRO", ""]) {
      expect(parsePresent({ kind: "video", id }).ok).toBe(false);
    }
    expect(parsePresent({ kind: "image", id: "video-binary-search-intro" }).ok).toBe(false); // right id, wrong kind
    expect(parsePresent({ kind: "video", id: "image-hash-buckets" }).ok).toBe(false);
  });
  it("rejects markup, scripts, URLs and extra fields in any position", () => {
    const bad: unknown[] = [
      { kind: "visual", id: "<script>alert(1)</script>" },
      { kind: "visual", id: "binary-search", html: "<img src=x onerror=alert(1)>" },
      { kind: "workspace", view: "code", url: "https://evil.example" },
      { kind: "workspace", view: "javascript:alert(1)" },
      { kind: "workspace", id: "binary-search" }, // a field that does not belong to the kind
      { kind: "close", id: "x" },
      { kind: "eval", id: "1+1" },
      { kind: "visual" },
      "binary-search",
      ["visual", "binary-search"],
      42,
      {},
    ];
    for (const b of bad) expect(parsePresent(b).ok, JSON.stringify(b)).toBe(false);
  });
  it("salvages a demonstration with hostile parameters by dropping every parameter, so nothing hostile survives", () => {
    const hostile = [
      { array: [1, 2, 3], onclick: "x" },
      { keys: ["<b>", "dog"] },
      { keys: ["<img src=x onerror=alert(1)>", "dog"], lookup: "javascript:alert(1)" },
      { values: [1, 2, 3], op: "rm -rf" },
      { n: "3; drop table" },
    ];
    const id = ["binary-search", "hash-map", "hash-map", "linked-list", "recursion"] as const;
    hostile.forEach((params, i) => {
      const r = ok({ kind: "visual", id: id[i], params });
      expect(r.notes).toContain("params-dropped");
      const out = JSON.stringify(r.action);
      expect(out).not.toMatch(/onclick|<|javascript:|drop table|rm -rf/);
    });
  });
  it("drops hostile parameters for the sorting and stack/queue demonstrations too", () => {
    const sorting = ok({ kind: "visual", id: "sorting", params: { algo: "rm -rf" } });
    expect(sorting.notes).toContain("params-dropped");
    expect(sorting.action).toEqual({ kind: "visual", id: "sorting" });
    const sq = ok({ kind: "visual", id: "stack-queue", params: { structure: "<script>alert(1)</script>" } });
    expect(sq.notes).toContain("params-dropped");
    expect(sq.action).toEqual({ kind: "visual", id: "stack-queue" });
    expect(ok({ kind: "visual", id: "sorting", params: { algo: "merge", array: [4, 1, 3, 2] } }).action).toEqual({ kind: "visual", id: "sorting", params: { algo: "merge", array: [4, 1, 3, 2] } });
    expect(ok({ kind: "visual", id: "stack-queue", params: { structure: "brackets", values: [3, 4], array: [1, 2, 3] } }).action).toEqual({ kind: "visual", id: "stack-queue", params: { structure: "brackets", values: [3, 4] } });
  });
  it("shows the default sorting demonstration when the list is too long to follow, like any other out-of-range parameter", () => {
    const r = ok({ kind: "visual", id: "sorting", params: { algo: "quick", array: Array.from({ length: 12 }, (_, i) => 12 - i) } });
    expect(r.notes).toContain("params-reset");
    expect(r.action).toEqual({ kind: "visual", id: "sorting" });
    const { visual } = resolveVisual("sorting", { algo: "quick", array: Array.from({ length: 12 }, (_, i) => i) });
    expect(visual).toMatchObject({ params: { algo: "bubble", array: [5, 2, 9, 1, 7, 3] } });
    expect(resolveVisual("sorting", { algo: "merge" }).visual).toMatchObject({ params: { algo: "merge", array: [5, 2, 9, 1, 7, 3] } });
    expect(resolveVisual("stack-queue", undefined).visual).toMatchObject({ params: { structure: "stack" } });
  });
  it("treats nothing as nothing", () => {
    expect(parsePresent(null).ok).toBe(false);
    expect(parsePresent(undefined).ok).toBe(false);
  });
  it("shows the default demonstration when a parameter is out of range, instead of losing the demonstration", () => {
    const r = ok({ kind: "visual", id: "recursion", params: { fn: "fibonacci", n: 6 } });
    expect(r.notes).toContain("params-reset");
    expect(r.action).toEqual({ kind: "visual", id: "recursion" });
    expect(resolveVisual("recursion", { fn: "fibonacci", n: 6 }).visual).toMatchObject({ params: { fn: "factorial", n: 4 } });
    const wild = ok({ kind: "visual", id: "binary-search", params: { array: Array.from({ length: 5000 }, (_, i) => i), target: 1e12 } });
    expect(wild.notes).toContain("params-dropped");
    expect(wild.action).toEqual({ kind: "visual", id: "binary-search" });
    expect(resolveVisual("binary-search", undefined).visual).toMatchObject({ params: { array: expect.any(Array) } });
  });
  it("only keeps the parameters that belong to the demonstration", () => {
    const r = ok({ kind: "visual", id: "binary-search", params: { array: [1, 5, 9, 13], target: 9, keys: ["a", "b"], n: 3 } });
    expect(r.action).toMatchObject({ params: { array: [1, 5, 9, 13], target: 9 } });
    expect((r.action as { params: object }).params).not.toHaveProperty("keys");
    const legacy = ok({ kind: "visual", id: "big-o", params: { n: 3 } });
    expect(legacy.action).toEqual({ kind: "visual", id: "big-o" });
  });
  it("fills in what is missing from the parameters", () => {
    const { visual } = resolveVisual("hash-map", { keys: ["ant", "bee", "cow"] });
    expect(visual).toMatchObject({ params: { keys: ["ant", "bee", "cow"], lookup: "cow" } });
  });
  it("re-checks an action that arrives from outside", () => {
    expect(isPresentAction({ kind: "video", id: "video-hash-table-visual" })).toBe(true);
    expect(isPresentAction({ kind: "video", id: "nope" })).toBe(false);
  });
  it("labels buttons from the registry, never from model text", () => {
    expect(describePresent({ kind: "visual", id: "binary-search" })).toBe(VISUALS["binary-search"].title);
    expect(describePresent({ kind: "video", id: "video-binary-search-intro" })).toBe("Introduction to binary search");
    expect(describePresent({ kind: "workspace", view: "whiteboard" })).toBe("Open the whiteboard");
  });
});

const ctx = (over: Partial<PresentContext> = {}): PresentContext => ({
  mode: "learning",
  phase: "approach",
  helpKind: null,
  problemId: "algo-two-sum",
  problemTopics: PROBLEMS.find((p) => p.id === "algo-two-sum")!.topics,
  rubricVisuals: RUBRICS["algo-two-sum"].visuals,
  ...over,
});

describe("presentation policy by mode", () => {
  it("realistic mode shows no teaching material at all during the interview, only the editor and whiteboard", () => {
    for (const phase of ["introduction", "approach", "implementation", "testing", "followups", "completion"] as const) {
      for (const helpKind of [null, "hint", "explain", "example"] as const) {
        const a = presentAllowance(ctx({ mode: "realistic", phase, helpKind }));
        expect(a.visuals).toEqual([]);
        expect(a.videos).toEqual([]);
        expect(a.images).toEqual([]);
        expect(a.examples).toEqual([]);
      }
    }
    const a = presentAllowance(ctx({ mode: "realistic", phase: "approach" }));
    expect(a.workspace).toBe(true);
    expect(checkPresent({ kind: "visual", id: "binary-search" }, a).ok).toBe(false);
    expect(checkPresent({ kind: "video", id: "video-hash-table-visual" }, a).ok).toBe(false);
    expect(checkPresent({ kind: "workspace", view: "whiteboard" }, a).ok).toBe(true);
  });
  it("no switching during small talk", () => {
    expect(presentAllowance(ctx({ mode: "realistic", phase: "introduction" })).workspace).toBe(false);
    expect(presentAllowance(ctx({ phase: "experience" }))).toEqual({ ...NOTHING });
  });
  it("learning mode, unprompted: only what fits the problem", () => {
    const a = presentAllowance(ctx());
    expect(a.visuals).toContain("hash-lookup");
    expect(a.visuals).toContain("hash-map");
    expect(a.visuals).not.toContain("binary-search");
    expect(a.videos).toContain("video-hash-table-visual");
    expect(a.videos).not.toContain("video-recursion-visual");
    expect(a.asked).toBe(false);
  });
  it("learning mode, when asked to explain: the whole library", () => {
    const a = presentAllowance(ctx({ helpKind: "explain", phase: "clarification" }));
    expect(a.asked).toBe(true);
    expect(a.visuals).toEqual([...VISUAL_IDS]);
    expect(a.videos).toContain("video-recursion-visual");
  });
  it("never offers the code example that is the answer to this very problem", () => {
    const own = presentAllowance(ctx({ helpKind: "example" }));
    expect(own.examples).not.toContain("two-sum-hash-map");
    expect(own.examples).toContain("binary-search-python");
    // but it is fine for a different problem on the same topic
    const other = presentAllowance(ctx({ problemId: "algo-longest-unique", problemTopics: ["hash maps"], helpKind: "example" }));
    expect(other.examples).toContain("two-sum-hash-map");
  });
  it("is refused by checkPresent when the id is real but not allowed right now", () => {
    const a = presentAllowance(ctx());
    expect(checkPresent({ kind: "visual", id: "recursion" }, a)).toEqual({ ok: false, reason: "visual-not-allowed" });
    expect(checkPresent({ kind: "code_example", id: "two-sum-hash-map" }, a).ok).toBe(false);
    expect(checkPresent({ kind: "close" }, NOTHING).ok).toBe(true);
  });
  it("maps the words in the problem bank onto library topics", () => {
    expect(topicsForProblem(["hash maps", "arrays", "time complexity"]).sort()).toEqual(["complexity", "hash-maps"]);
    expect(topicsForProblem(["queues", "sliding window"]).sort()).toEqual(["sliding-window", "stacks-queues"]);
  });
  it("builds a study list for the summary, without giving away the solution to the problem just done", () => {
    const s = studyListForProblem(["hash maps", "arrays", "time complexity"], "algo-two-sum");
    expect(s.visuals).toContain("hash-map");
    expect(s.videos.length).toBeGreaterThan(0);
    expect(s.examples.map((e) => e.id)).not.toContain("two-sum-hash-map");
  });
});

describe("the registry", () => {
  it("is well formed: unique ids, canonical links, every video has an id and a check date", () => {
    const ids = new Set(RESOURCES.map((r) => r.id));
    expect(ids.size).toBe(RESOURCES.length);
    for (const r of RESOURCES) {
      expect(r.availability.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.attribution.author.length).toBeGreaterThan(0);
      if (r.kind === "video") {
        expect(r.url).toBe(`https://www.youtube.com/watch?v=${r.videoId}`);
        expect(embedUrl(r)).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}\?/);
      } else {
        expect(r.src).toMatch(/^\/learn\/[a-z0-9-]+\.svg$/);
      }
    }
  });
  it("keeps the 'unavailable' ones out of everything the interviewer can reach", () => {
    expect(getAvailableResource("video-binary-search-intro", "video")).not.toBeNull();
    expect(availableResources().length).toBe(RESOURCES.filter((r) => r.availability.status === "available").length);
  });
  it("has at least a demonstration, a video and an example for each topic it claims to cover, and lists what it lacks", () => {
    const covered = ["binary-search", "hash-maps", "linked-lists", "recursion", "sorting", "stacks-queues"] as const;
    for (const t of covered) {
      expect(VISUAL_IDS.some((id) => VISUALS[id].topic === t && VISUALS[id].kind === "stepper")).toBe(true);
      expect(availableResources("video").some((r) => r.topic === t)).toBe(true);
      expect(CODE_EXAMPLES.some((e) => e.topic === t)).toBe(true);
    }
    for (const { topic } of PLANNED_VISUAL_TOPICS) {
      expect(VISUAL_IDS.some((id) => VISUALS[id].topic === topic)).toBe(false);
      expect(availableResources().some((r) => r.topic === topic)).toBe(false);
      expect(TOPICS).toContain(topic);
      expect(TOPIC_LABEL[topic]).toBeTruthy();
    }
  });
  it("code example notes point at real lines", () => {
    for (const e of CODE_EXAMPLES) {
      for (const n of e.notes) {
        expect(n.lines[0]).toBeGreaterThanOrEqual(0);
        expect(n.lines[1]).toBeLessThan(e.code.length);
        expect(n.lines[0]).toBeLessThanOrEqual(n.lines[1]);
      }
    }
  });
  it("code examples that give away a problem name a real problem", () => {
    for (const e of CODE_EXAMPLES) for (const id of e.solves) expect(PROBLEMS.some((p) => p.id === id)).toBe(true);
  });
});
