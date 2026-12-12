import { describe, expect, it } from "vitest";
import { PHASES, PHASE_INFO, budgetEnd, defaultNext, isAllowedTransition, phaseIndex } from "@/lib/live/engine/phases";
import { checkClaims, emptyFacts, recordRun, sanitizeClaims, type Facts } from "@/lib/live/engine/facts";
import {
  deterministicTransition,
  fractions,
  guardsAllow,
  hintDecision,
  idleCheckInDue,
  reconcilePhase,
  shouldCallModel,
  shouldOfferHint,
  silenceBeforeSendingMs,
  timePolicy,
  turnBudgetPolicy,
  type PolicyContext,
} from "@/lib/live/engine/policy";
import { addObservations, enterPhase, initialEngine, latestByCriterion } from "@/lib/live/engine/state";
import { getProblem } from "@/lib/live/problems";
import type { RunResult } from "@/lib/live/types";

const problem = getProblem("algo-two-sum")!;

function run(passed: number, extra: Partial<RunResult> = {}): RunResult {
  const tests = problem.tests.map((_, index) => ({ index, passed: index < passed, actual: index < passed ? "[0, 1]" : "[]", error: null, ms: 1 }));
  return { kind: "tests", ok: passed === problem.tests.length, stdout: "", error: null, timedOut: false, tests, ms: 5, at: 1000, ...extra };
}
const facts = (...runs: RunResult[]): Facts => runs.reduce((f, r) => recordRun(f, r, problem, "def two_sum(n, t):\n    return []\n"), emptyFacts());
const passingAll = facts(run(7));
const failing = facts(run(3));

function ctx(over: Partial<PolicyContext> = {}): PolicyContext {
  return {
    mode: "realistic",
    phase: "implementation",
    history: ["introduction", "experience", "presentation", "clarification", "approach", "implementation"].map((phase, i) => ({ phase: phase as never, at: i, reason: "x" })),
    facts: emptyFacts(),
    elapsedFrac: 0.4,
    remainingFrac: 0.6,
    timeUp: false,
    sharing: true,
    hintLevel: 0,
    hintRequestsDenied: 0,
    phaseTurns: 0,
    ...over,
  };
}

describe("the phase machine", () => {
  it("has eleven phases and time shares that add up to the whole interview", () => {
    expect(PHASES).toHaveLength(11);
    expect(PHASES.reduce((n, p) => n + PHASE_INFO[p].share, 0)).toBeCloseTo(1, 5);
    expect(budgetEnd("completion")).toBeCloseTo(1, 5);
    expect(budgetEnd("introduction")).toBeCloseTo(0.03, 5);
  });

  it("moves forward step by step and allows only the planned steps back", () => {
    expect(isAllowedTransition("introduction", "experience")).toBe(true);
    expect(isAllowedTransition("implementation", "testing")).toBe(true);
    expect(isAllowedTransition("testing", "implementation")).toBe(true);
    expect(isAllowedTransition("approach", "clarification")).toBe(true);
    expect(isAllowedTransition("introduction", "implementation")).toBe(false);
    expect(isAllowedTransition("complexity", "introduction")).toBe(false);
    expect(isAllowedTransition("completion", "followups")).toBe(false);
    expect(defaultNext("followups")).toBe("candidate_questions");
    expect(defaultNext("completion")).toBeNull();
  });
});

describe("reconciling what the model proposes with the rules", () => {
  it("accepts a legal, guarded move", () => {
    expect(reconcilePhase("implementation", "testing", ctx({ facts: failing })).phase).toBe("testing");
  });

  it("will not skip ahead: complexity needs passing tests, and followups need complexity", () => {
    expect(reconcilePhase("testing", "complexity", ctx({ phase: "testing", facts: failing })).reason).toMatch(/blocked/);
    expect(reconcilePhase("testing", "complexity", ctx({ phase: "testing", facts: passingAll })).phase).toBe("complexity");
    expect(reconcilePhase("testing", "followups", ctx({ phase: "testing", facts: passingAll })).phase).toBe("testing");
  });

  it("will not let the candidate finish without a chance to ask questions, unless time is up", () => {
    const c = ctx({ phase: "followups" });
    expect(guardsAllow("completion", c).ok).toBe(false);
    expect(guardsAllow("completion", { ...c, timeUp: true }).ok).toBe(true);
    expect(guardsAllow("completion", { ...c, endRequested: true }).ok).toBe(true);
  });

  it("a realistic interview does not start coding before an approach was discussed", () => {
    const noApproach = ctx({ phase: "clarification", history: [{ phase: "clarification", at: 0, reason: "" }], elapsedFrac: 0.1, remainingFrac: 0.9 });
    expect(guardsAllow("implementation", noApproach).ok).toBe(false);
    expect(guardsAllow("implementation", { ...noApproach, mode: "learning" }).ok).toBe(true);
  });

  it("the clock overrides the model: little time left jumps to the candidate's questions, time up ends it", () => {
    expect(timePolicy(ctx({ phase: "testing", remainingFrac: 0.1, elapsedFrac: 0.9 }))?.to).toBe("candidate_questions");
    expect(timePolicy(ctx({ phase: "testing", timeUp: true, remainingFrac: 0, elapsedFrac: 1 }))?.to).toBe("completion");
    expect(reconcilePhase("testing", "testing", ctx({ phase: "testing", remainingFrac: 0.1, elapsedFrac: 0.9 })).reason).toMatch(/time/);
    expect(timePolicy(ctx({ phase: "approach", elapsedFrac: 0.36, remainingFrac: 0.64 }))?.to).toBe("implementation");
    expect(timePolicy(ctx({ phase: "implementation" }))).toBeNull();
    // pacing is one step at a time: from the problem statement the clock asks for an approach, not for code
    expect(timePolicy(ctx({ phase: "presentation", elapsedFrac: 0.22, remainingFrac: 0.78 }))?.to).toBe("approach");
    expect(timePolicy(ctx({ phase: "presentation", elapsedFrac: 0.1, remainingFrac: 0.9 }))).toBeNull();
  });

  it("a test run means they are testing, and a full pass means complexity", () => {
    expect(deterministicTransition({ type: "test_run" }, ctx({ facts: failing }))?.to).toBe("testing");
    expect(deterministicTransition({ type: "test_run" }, ctx({ phase: "testing", facts: passingAll }))?.to).toBe("complexity");
    expect(deterministicTransition({ type: "test_run" }, ctx({ phase: "testing", facts: failing }))).toBeNull();
    expect(deterministicTransition({ type: "candidate_response", via: "chat" }, ctx())).toBeNull();
  });
});

describe("phases that have used their exchanges", () => {
  it("move on by the rules, so a model that likes a topic cannot stay on it", () => {
    expect(turnBudgetPolicy(ctx({ phase: "experience", phaseTurns: 1, history: [{ phase: "experience", at: 0, reason: "" }] }))).toBeNull();
    expect(turnBudgetPolicy(ctx({ phase: "experience", phaseTurns: 2, history: [{ phase: "experience", at: 0, reason: "" }] }))).toMatchObject({ to: "presentation" });
    expect(turnBudgetPolicy(ctx({ phase: "introduction", phaseTurns: 2 }))).toMatchObject({ to: "experience" });
  });

  it("never applies to the working phases, and respects the guards", () => {
    expect(turnBudgetPolicy(ctx({ phase: "implementation", phaseTurns: 50 }))).toBeNull();
    expect(turnBudgetPolicy(ctx({ phase: "testing", phaseTurns: 50 }))).toBeNull();
    // the approach discussion has run long but the interview history says approach was never visited: the guard holds
    expect(turnBudgetPolicy(ctx({ phase: "approach", phaseTurns: 6 }))).toMatchObject({ to: "implementation" });
    expect(turnBudgetPolicy(ctx({ phase: "complexity", phaseTurns: 4 }))).toBeNull(); // the guard: complexity was never visited
    expect(turnBudgetPolicy(ctx({ phase: "complexity", phaseTurns: 4, history: [{ phase: "complexity", at: 0, reason: "" }] }))?.to).toBe("followups");
    expect(turnBudgetPolicy(ctx({ phase: "followups", phaseTurns: 3 }))).toBeNull(); // followups was never visited in this fabricated history
    const visitedFollowups = ctx({ phase: "followups", phaseTurns: 3, history: [{ phase: "followups", at: 0, reason: "" }] });
    expect(turnBudgetPolicy(visitedFollowups)?.to).toBe("candidate_questions");
    expect(turnBudgetPolicy(ctx({ phase: "completion", phaseTurns: 9 }))).toBeNull();
  });
});

describe("hints", () => {
  it("learning mode gives the next level on request, up to three, then none", () => {
    const c = ctx({ mode: "learning" });
    expect(hintDecision(c, "hint")).toMatchObject({ allowed: true, level: 1 });
    expect(hintDecision({ ...c, hintLevel: 2 }, "hint")).toMatchObject({ allowed: true, level: 3 });
    expect(hintDecision({ ...c, hintLevel: 3 }, "hint")).toMatchObject({ allowed: false, reason: "no-hints-left" });
  });

  it("realistic mode asks what you have tried before the first hint, then nudges, and keeps the big hint for 'stuck'", () => {
    const empty = ctx({ phase: "approach" });
    expect(hintDecision(empty, "hint")).toMatchObject({ allowed: false, reason: "ask-attempt-first" });
    expect(hintDecision({ ...empty, hintRequestsDenied: 1 }, "hint")).toMatchObject({ allowed: true, level: 1 });
    // also before they have even started on the approach
    expect(hintDecision(ctx({ phase: "clarification" }), "hint")).toMatchObject({ allowed: false, reason: "ask-attempt-first" });
    const coded = ctx({ facts: { ...failing, codeWritten: true }, hintLevel: 2 });
    expect(hintDecision(coded, "hint")).toMatchObject({ allowed: false, reason: "realistic-limit" });
    expect(hintDecision(coded, "stuck")).toMatchObject({ allowed: true, level: 3, significant: true });
  });

  it("no hints in the introduction or the wrap-up", () => {
    expect(hintDecision(ctx({ phase: "introduction", mode: "learning" }), "hint").reason).toBe("not-in-working-phase");
    expect(hintDecision(ctx({ phase: "completion", mode: "learning" }), "hint").allowed).toBe(false);
  });

  it("only offers a hint after repeated failures, and later in realistic mode", () => {
    const f2 = facts(run(1), run(2));
    expect(shouldOfferHint(ctx({ mode: "learning", facts: f2 }))).toBe(true);
    expect(shouldOfferHint(ctx({ mode: "realistic", facts: f2 }))).toBe(false);
    expect(shouldOfferHint(ctx({ mode: "learning", facts: f2, sharing: false }))).toBe(false);
  });
});

describe("which events are worth a request", () => {
  const prev = emptyFacts();
  it("never calls the AI about test runs when the workspace is not shared", () => {
    expect(shouldCallModel({ type: "test_run" }, ctx({ sharing: false, facts: passingAll }), prev).call).toBe(false);
  });

  it("realistic mode stays quiet during testing, except for a first full pass or a long run of failures", () => {
    expect(shouldCallModel({ type: "test_run" }, ctx({ facts: facts(run(2)) }), prev).call).toBe(false);
    expect(shouldCallModel({ type: "test_run" }, ctx({ facts: passingAll }), prev).call).toBe(true);
    const three = facts(run(1), run(1), run(1));
    expect(shouldCallModel({ type: "test_run" }, ctx({ facts: three }), facts(run(1), run(1))).call).toBe(true);
  });

  it("learning mode reacts to the first run and to a change of result, not to every run", () => {
    const l = (f: Facts) => ctx({ mode: "learning", facts: f });
    expect(shouldCallModel({ type: "test_run" }, l(facts(run(2))), prev).call).toBe(true);
    // the second failure in a row is worth a word, the third in a row is not
    expect(shouldCallModel({ type: "test_run" }, l(facts(run(2), run(3))), facts(run(2))).call).toBe(true);
    expect(shouldCallModel({ type: "test_run" }, l(facts(run(2), run(3), run(4))), facts(run(2), run(3))).call).toBe(false);
    expect(shouldCallModel({ type: "test_run" }, l(facts(run(2), run(7))), facts(run(2))).call).toBe(true);
  });

  it("always calls for a candidate's answer, a help request, and the clock", () => {
    for (const e of [{ type: "candidate_response", via: "voice" }, { type: "help_requested", kind: "hint" }, { type: "time_up" }, { type: "session_start" }] as const) {
      expect(shouldCallModel(e, ctx(), prev).call).toBe(true);
    }
  });
});

describe("a quiet candidate", () => {
  const base = { mode: "realistic" as const, phase: "implementation" as const, idleMs: 7 * 60_000, sinceLastCheckInMs: null, busy: false };
  it("is left alone while thinking, and checked on only after a long silence", () => {
    expect(idleCheckInDue({ ...base, idleMs: 2 * 60_000 })).toBe(false);
    expect(idleCheckInDue(base)).toBe(true);
    expect(idleCheckInDue({ ...base, mode: "learning", idleMs: 3.5 * 60_000 })).toBe(true);
  });
  it("is not checked on again soon, nor in phases where they are not working, nor while busy", () => {
    expect(idleCheckInDue({ ...base, sinceLastCheckInMs: 2 * 60_000 })).toBe(false);
    expect(idleCheckInDue({ ...base, phase: "complexity" })).toBe(false);
    expect(idleCheckInDue({ ...base, busy: true })).toBe(false);
  });
  it("waits longer for explanations than for short answers before treating speech as finished", () => {
    expect(silenceBeforeSendingMs("approach")).toBeGreaterThan(silenceBeforeSendingMs("implementation"));
    expect(fractions(30_000, 60_000)).toEqual({ elapsedFrac: 0.5, remainingFrac: 0.5, timeUp: false });
  });
});

describe("facts and honesty", () => {
  it("records what was actually observed", () => {
    expect(emptyFacts().last).toBeNull();
    const f = facts(run(2), run(7));
    expect(f.testRuns).toBe(2);
    expect(f.everAllPassed).toBe(true);
    expect(f.bestPassed).toBe(7);
    expect(f.consecutiveFailingRuns).toBe(0);
    expect(f.codeWritten).toBe(true);
    expect(facts(run(1), run(1)).consecutiveFailingRuns).toBe(2);
  });

  it("flags 'all tests pass' when nothing was run, when the last run failed, and when the workspace is not shared", () => {
    const claim = "Great, all the tests pass now.";
    expect(checkClaims(claim, emptyFacts(), true)).toHaveLength(1);
    expect(checkClaims(claim, failing, true)).toHaveLength(1);
    expect(checkClaims(claim, passingAll, false)).toHaveLength(1);
    expect(checkClaims(claim, passingAll, true)).toHaveLength(0);
  });

  it("flags success claims about code that never ran, or that errored, but allows them after a clean run", () => {
    const ok = "Your code ran successfully.";
    expect(checkClaims(ok, emptyFacts(), true)).toHaveLength(1);
    expect(checkClaims(ok, facts(run(3, { error: "Traceback ... NameError" })), true)).toHaveLength(1);
    expect(checkClaims(ok, passingAll, true)).toHaveLength(0);
    expect(checkClaims("It works fine.", passingAll, true).length).toBeLessThanOrEqual(1);
  });

  it("flags made-up counts and error claims, and accepts the right numbers", () => {
    expect(checkClaims("You are at 5 of 7 tests now.", failing, true)).toHaveLength(1);
    expect(checkClaims("You are at 3 of 7 tests now.", failing, true)).toHaveLength(0);
    expect(checkClaims("Your function throws an error on empty input.", passingAll, true)).toHaveLength(1);
    expect(checkClaims("Your function throws an error on empty input.", facts(run(3, { error: "ValueError" })), true)).toHaveLength(0);
  });

  it("does not flag questions, hopes and instructions", () => {
    for (const s of ["Do you think all the tests will pass?", "Run it and see if all tests pass.", "Once the tests pass we can talk about complexity.", "What would make your solution work correctly?"]) {
      expect(checkClaims(s, emptyFacts(), true), s).toHaveLength(0);
    }
  });

  it("removes only the unsupported sentences and says plainly that nothing is verified", () => {
    const msg = "Nice structure. All the tests pass. What is the complexity?";
    const v = checkClaims(msg, emptyFacts(), true);
    expect(v).toHaveLength(1);
    const clean = sanitizeClaims(msg, v);
    expect(clean).not.toMatch(/tests pass/i);
    expect(clean).toContain("Nice structure.");
    expect(clean).toContain("What is the complexity?");
    expect(clean).toMatch(/haven't seen a verified result/);
    expect(sanitizeClaims("All tests pass.", checkClaims("All tests pass.", emptyFacts(), true))).toBe("I haven't seen a verified result for that yet.");
  });
});

describe("engine state", () => {
  it("starts in the introduction, records moves, and caps observations", () => {
    let s = initialEngine(0);
    expect(s.phase).toBe("introduction");
    s = enterPhase(s, "experience", "ok", 5);
    expect(s.history.map((h) => h.phase)).toEqual(["introduction", "experience"]);
    expect(enterPhase(s, "experience", "again", 9)).toBe(s);
    for (let i = 0; i < 60; i++) s = addObservations(s, [{ criterion: "communication", rating: "ok", evidence: "observed", note: `n${i}` }], 10 + i);
    expect(s.observations).toHaveLength(40);
    expect(s.observations.at(-1)!.phase).toBe("experience");
  });

  it("summarises the newest known rating per area and ignores 'unknown'", () => {
    let s = initialEngine(0);
    s = addObservations(s, [{ criterion: "testing", rating: "weak", evidence: "observed", note: "a" }], 1);
    s = addObservations(s, [{ criterion: "testing", rating: "strong", evidence: "observed", note: "b" }, { criterion: "complexity", rating: "unknown", evidence: "inferred", note: "c" }], 2);
    const latest = latestByCriterion(s.observations);
    expect(latest.testing?.rating).toBe("strong");
    expect(latest.complexity).toBeUndefined();
    expect(phaseIndex("testing")).toBe(6);
  });
});
