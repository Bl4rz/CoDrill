import { describe, expect, it } from "vitest";
import { applyLocalEvent, applyTurnResult, buildTurnRequest, hydrateSession, noteExperience, type ClientTurnResult } from "@/lib/live/engine/client";
import { engineTurnSchema } from "@/lib/live/engine/schema";
import { emptyFacts, recordRun } from "@/lib/live/engine/facts";
import { enterPhase, initialEngine } from "@/lib/live/engine/state";
import { newSession } from "@/lib/live/storage";
import { getProblem } from "@/lib/live/problems";
import { DEFAULT_SETTINGS, type LiveSession, type RunResult } from "@/lib/live/types";

const problem = getProblem("algo-two-sum")!;
const T0 = 1_000_000;

function session(over: Partial<LiveSession> = {}): LiveSession {
  const s = newSession({ ...DEFAULT_SETTINGS, mode: "realistic" }, problem, T0);
  return { ...s, ...over };
}
const result = (over: Partial<ClientTurnResult> = {}): ClientTurnResult => ({
  message: "ok", phase: "introduction", transition: null, nextAction: "wait_for_candidate", visualId: null, observations: [], summary: "", hintLevel: 0, hintDenied: false, followupConsumed: false, degraded: false, ...over,
});
function run(passed: number): RunResult {
  const tests = problem.tests.map((_, index) => ({ index, passed: index < passed, actual: "x", error: null, ms: 1 }));
  return { kind: "tests", ok: passed === 7, stdout: "", error: null, timedOut: false, tests, ms: 1, at: T0 + 5000 };
}

describe("a new session", () => {
  it("starts in the introduction with an empty memory and no facts", () => {
    const s = session();
    expect(s.engine!.phase).toBe("introduction");
    expect(s.engine!.hintLevel).toBe(0);
    expect(s.facts!.testRuns).toBe(0);
  });

  it("an older saved session gets an engine that matches where it was", () => {
    const old = { ...session(), engine: undefined, facts: undefined, messages: [{ id: "1", speaker: "interviewer" as const, text: "hi", at: 1 }], hintsUsed: [0, 1] };
    const h = hydrateSession(old, T0 + 10);
    expect(h.engine!.phase).toBe("approach");
    expect(h.engine!.hintLevel).toBe(2);
    expect(h.facts).toBeTruthy();
    const coded = hydrateSession({ ...old, code: "def two_sum(a, b):\n    return [0, 1]\n" }, T0 + 10);
    expect(coded.engine!.phase).toBe("implementation");
    expect(hydrateSession(session()).engine!.phase).toBe("introduction");
  });
});

describe("building a turn", () => {
  const msgs = [
    { id: "1", speaker: "interviewer" as const, text: "How would you approach it?", at: 1 },
    { id: "2", speaker: "candidate" as const, text: "With a loop.", at: 2, via: "chat" as const },
  ];

  it("produces a request the server accepts, and leaves out the message being answered", () => {
    const s = { ...session(), messages: msgs };
    const { request } = buildTurnRequest({ session: s, event: { type: "candidate_response", via: "chat" }, message: "With a loop.", code: s.code, lastSeenCode: null, now: T0 + 60_000 });
    expect(engineTurnSchema.safeParse(request).success).toBe(true);
    expect(request.recent.map((m) => m.text)).toEqual(["How would you approach it?"]);
    expect(request.message).toBe("With a loop.");
    expect(request.elapsedSeconds).toBe(60);
    expect(request.remainingSeconds).toBe(30 * 60 - 60);
  });

  it("sends only the last few messages, however long the interview has been", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ id: String(i), speaker: "candidate" as const, text: `m${i}`, at: i }));
    const { request } = buildTurnRequest({ session: { ...session(), messages: many }, event: { type: "idle_checkin" }, code: "x", lastSeenCode: null, now: T0 });
    expect(request.recent.length).toBeLessThanOrEqual(6);
    expect(request.recent.at(-1)!.text).toBe("m39");
  });

  it("sends no code while the workspace is not shared, and the code plus a change summary once it is", () => {
    const off = buildTurnRequest({ session: session(), event: { type: "idle_checkin" }, code: "secret = 1", lastSeenCode: null, now: T0 });
    expect(off.request.workspace).toBeNull();
    expect(JSON.stringify(off.request)).not.toContain("secret = 1");
    expect(off.seenCode).toBeNull();
    const on = buildTurnRequest({ session: { ...session(), sharing: true }, event: { type: "idle_checkin" }, code: "a\nb\nc", lastSeenCode: "a\nb", now: T0 });
    expect(on.request.workspace?.code).toBe("a\nb\nc");
    expect(on.request.workspace?.changes).toMatch(/1 line added/);
    expect(on.seenCode).toBe("a\nb\nc");
  });

  it("carries the verified facts, the phases visited so far, and how long this phase has lasted", () => {
    let s = session();
    s = { ...s, engine: enterPhase(enterPhase(s.engine!, "experience", "x", T0 + 1000), "presentation", "x", T0 + 5000), facts: recordRun(emptyFacts(), run(3), problem, "x = 1") };
    const { request } = buildTurnRequest({ session: s, event: { type: "test_run" }, code: "x", lastSeenCode: null, now: T0 + 15_000 });
    expect(request.engine.visited).toEqual(["introduction", "experience", "presentation"]);
    expect(request.engine.phaseElapsedSeconds).toBe(10);
    expect(request.facts.last?.passed).toBe(3);
  });
});

describe("applying what the interviewer decided", () => {
  it("records a phase change with its reason, counts the turn and keeps the memory", () => {
    const e = applyTurnResult(initialEngine(T0), result({ phase: "experience", transition: { from: "introduction", to: "experience", reason: "interviewer" }, summary: "Greeted; they are ready." }), T0 + 5);
    expect(e.phase).toBe("experience");
    expect(e.history.at(-1)).toMatchObject({ phase: "experience", reason: "interviewer" });
    expect(e.turns).toBe(1);
    expect(e.summary).toBe("Greeted; they are ready.");
    expect(e.phaseTurns).toBe(1); // the turn that moved into the phase counts
    expect(applyTurnResult(e, result({ phase: "experience" }), T0 + 9).phaseTurns).toBe(2);
    expect(applyTurnResult(e, result({ phase: "presentation", transition: { from: "experience", to: "presentation", reason: "x" } }), T0 + 9).phaseTurns).toBe(1);
  });

  it("raises the hint level when one was given, counts refusals, and never lowers the level", () => {
    let e = initialEngine(T0);
    e = applyTurnResult(e, result({ hintDenied: true }), 1);
    e = applyTurnResult(e, result({ hintDenied: true }), 2);
    expect(e.hintRequestsDenied).toBe(2);
    e = applyTurnResult(e, result({ hintLevel: 1 }), 3);
    expect(e).toMatchObject({ hintLevel: 1, hintRequestsDenied: 0 });
    e = applyTurnResult(e, result({ hintLevel: 3 }), 4);
    e = applyTurnResult(e, result({ hintLevel: 2 }), 5);
    expect(e.hintLevel).toBe(3);
  });

  it("advances the follow-up counter and stores assessment notes against the phase they were made in", () => {
    let e = enterPhase(initialEngine(T0), "approach", "x", 1);
    e = applyTurnResult(e, result({ phase: "approach", followupConsumed: true, observations: [{ criterion: "problem_solving", rating: "ok", evidence: "observed", note: "Chose brute force." }] }), 2);
    expect(e.followupsAsked).toBe(1);
    expect(e.observations[0]).toMatchObject({ criterion: "problem_solving", phase: "approach", evidence: "observed" });
  });

  it("keeps a short note on their experience, only during that phase", () => {
    const base = enterPhase(initialEngine(T0), "experience", "x", 1);
    expect(noteExperience(base, "I have two years of Python.").experienceNote).toBe("I have two years of Python.");
    expect(noteExperience(initialEngine(T0), "hello").experienceNote).toBeNull();
    expect(noteExperience(base, "x".repeat(2000)).experienceNote!.length).toBeLessThanOrEqual(380);
  });
});

describe("changes that need no model", () => {
  it("running tests moves them into testing, and a full pass moves them to complexity", () => {
    let s = session({ sharing: true });
    s = { ...s, engine: enterPhase(enterPhase(s.engine!, "approach", "x", 1), "implementation", "x", 2) };
    s = { ...s, facts: recordRun(s.facts!, run(2), problem, "def two_sum(a,b): return []") };
    s = applyLocalEvent(s, { type: "test_run" }, T0 + 60_000);
    expect(s.engine!.phase).toBe("testing");
    s = { ...s, facts: recordRun(s.facts!, run(7), problem, "def two_sum(a,b): return []") };
    s = applyLocalEvent(s, { type: "test_run" }, T0 + 120_000);
    expect(s.engine!.phase).toBe("complexity");
  });

  it("does nothing when no move follows", () => {
    const s = session();
    expect(applyLocalEvent(s, { type: "candidate_response", via: "chat" }, T0)).toBe(s);
  });
});
