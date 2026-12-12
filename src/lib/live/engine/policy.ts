// The rules of the interview that do not need a language model: which phase changes are allowed, how
// hints are rationed, which events are worth a request, and when to check in on a quiet candidate.
// Pure functions, tested on their own, shared by the browser and the server.
import type { InterviewMode } from "../types";
import { lastRunPassedAll, type Facts } from "./facts";
import { PHASES, defaultNext, isAllowedTransition, phaseIndex, type InterviewPhase } from "./phases";
import { visited, type EngineState, type HintLevel } from "./state";
import type { EngineEvent } from "./events";

export interface PolicyContext {
  mode: InterviewMode;
  phase: InterviewPhase;
  history: EngineState["history"];
  facts: Facts;
  /** Share of the interview already used (0 to 1) */
  elapsedFrac: number;
  remainingFrac: number;
  timeUp: boolean;
  /** The candidate has shared their workspace, so the interviewer can see results */
  sharing: boolean;
  hintLevel: HintLevel;
  hintRequestsDenied: number;
  /** Interviewer turns spent in the current phase so far */
  phaseTurns: number;
  /** The candidate ended or asked to end */
  endRequested?: boolean;
}

export const fractions = (elapsedMs: number, durationMs: number) => {
  const elapsedFrac = Math.max(0, Math.min(1, elapsedMs / durationMs));
  return { elapsedFrac, remainingFrac: 1 - elapsedFrac, timeUp: elapsedMs >= durationMs };
};

// ---------------------------------------------------------------------------------------------- time

/** Phase changes the clock forces, whatever the model proposes. */
export function timePolicy(ctx: PolicyContext): { to: InterviewPhase; reason: string } | null {
  const i = phaseIndex(ctx.phase);
  if (ctx.timeUp && ctx.phase !== "completion") return { to: "completion", reason: "time is up" };
  if (ctx.remainingFrac <= 0.12 && i < phaseIndex("candidate_questions")) return { to: "candidate_questions", reason: "little time left" };
  if (ctx.elapsedFrac >= 0.7 && (ctx.phase === "implementation" || ctx.phase === "testing") && ctx.facts.everAllPassed) {
    return { to: "complexity", reason: "running short of time" };
  }
  // Pacing, one step at a time toward coding: discuss an approach by a fifth of the way in, start coding by a third.
  if (ctx.elapsedFrac >= 0.2 && i < phaseIndex("approach")) return { to: "approach", reason: "time to discuss the approach" };
  if (ctx.elapsedFrac >= 0.35 && i < phaseIndex("implementation")) return { to: "implementation", reason: "time to start coding" };
  return null;
}

/**
 * How many exchanges each phase is allowed before the interview moves on. A phase that has used its budget is
 * left by the rules, not by the model's judgement: a model that is enjoying a topic will happily stay on it.
 * Working phases (coding, testing) have no budget: they end when the candidate is done or the clock says so.
 */
export const PHASE_TURN_BUDGET: Partial<Record<InterviewPhase, number>> = {
  introduction: 2,
  experience: 2,
  presentation: 2,
  clarification: 5,
  approach: 6,
  complexity: 4,
  followups: 3,
  candidate_questions: 3,
};

/** The move that follows from a phase having used all its exchanges, if the guards allow it. */
export function turnBudgetPolicy(ctx: PolicyContext): { to: InterviewPhase; reason: string } | null {
  const budget = PHASE_TURN_BUDGET[ctx.phase];
  if (budget === undefined || ctx.phaseTurns < budget) return null;
  const to = defaultNext(ctx.phase);
  if (!to) return null;
  return guardsAllow(to, ctx).ok ? { to, reason: `enough time spent on ${ctx.phase}` } : null;
}

// -------------------------------------------------------------------------------------------- guards

/** Whether a phase may be entered right now, on top of the graph of allowed moves. */
export function guardsAllow(to: InterviewPhase, ctx: PolicyContext): { ok: boolean; why?: string } {
  const f = ctx.facts;
  const has = (p: InterviewPhase) => ctx.history.some((h) => h.phase === p);
  switch (to) {
    case "implementation":
      // A realistic interview does not let you start coding before you have explained your plan.
      if (ctx.mode === "realistic" && !has("approach") && ctx.elapsedFrac < 0.3) return { ok: false, why: "explain your approach first" };
      return { ok: true };
    case "testing":
      return f.codeWritten || f.testRuns > 0 ? { ok: true } : { ok: false, why: "no code to test yet" };
    case "complexity":
      return f.everAllPassed || ctx.elapsedFrac >= 0.7 || ctx.timeUp ? { ok: true } : { ok: false, why: "the code has not passed its tests yet" };
    case "followups":
      return has("complexity") || ctx.remainingFrac <= 0.25 ? { ok: true } : { ok: false, why: "complexity comes first" };
    case "candidate_questions":
      return has("followups") || ctx.remainingFrac <= 0.12 ? { ok: true } : { ok: false, why: "follow-ups come first" };
    case "completion":
      return has("candidate_questions") || ctx.timeUp || ctx.endRequested ? { ok: true } : { ok: false, why: "the candidate has not had a chance to ask questions" };
    default:
      return { ok: true };
  }
}

export interface Reconciled {
  phase: InterviewPhase;
  /** Why the phase ended up where it did, for the log and the tests */
  reason: string;
}

/** Turn what the model proposed into the phase that actually applies. The model suggests; the rules decide. */
export function reconcilePhase(current: InterviewPhase, proposed: InterviewPhase | null | undefined, ctx: PolicyContext): Reconciled {
  const forced = timePolicy(ctx);
  const want = proposed ?? current;
  // The clock wins whenever it asks for a later phase than the model did.
  if (forced && phaseIndex(forced.to) > phaseIndex(want) && phaseIndex(forced.to) > phaseIndex(current)) {
    return { phase: forced.to, reason: `time: ${forced.reason}` };
  }
  if (want === current) return { phase: current, reason: "stay" };
  if (!isAllowedTransition(current, want)) return { phase: current, reason: `not allowed: ${current} to ${want}` };
  const g = guardsAllow(want, ctx);
  if (!g.ok) return { phase: current, reason: `blocked: ${g.why}` };
  return { phase: want, reason: "accepted" };
}

/** Phase changes that follow from what happened, with no model involved (a test run means they are testing). */
export function deterministicTransition(event: EngineEvent, ctx: PolicyContext): { to: InterviewPhase; reason: string } | null {
  if (event.type === "test_run") {
    if (ctx.phase === "implementation" || ctx.phase === "approach" || ctx.phase === "clarification") {
      return guardsAllow("testing", ctx).ok ? { to: "testing", reason: "they ran tests" } : null;
    }
    if (ctx.phase === "testing" && lastRunPassedAll(ctx.facts) && guardsAllow("complexity", ctx).ok) return { to: "complexity", reason: "all tests passed" };
  }
  if (event.type === "phase_transition") return { to: event.to, reason: `requested (${event.reason})` };
  return null;
}

// ------------------------------------------------------------------------------------------- hints

export interface HintDecision {
  allowed: boolean;
  /** The level to give (1 nudge, 2 pointer, 3 outline). Null when not allowed. */
  level: 1 | 2 | 3 | null;
  reason: "ok" | "no-hints-left" | "not-in-working-phase" | "ask-attempt-first" | "realistic-limit";
  /** A hint that gives away a lot; the feedback should say so */
  significant: boolean;
}

const HINTABLE: InterviewPhase[] = ["clarification", "approach", "implementation", "testing", "complexity", "followups"];

export function hintDecision(ctx: PolicyContext, kind: "hint" | "stuck" | "explain" | "example"): HintDecision {
  const none = (reason: HintDecision["reason"]): HintDecision => ({ allowed: false, level: null, reason, significant: false });
  if (!HINTABLE.includes(ctx.phase)) return none("not-in-working-phase");
  if (ctx.hintLevel >= 3) return none("no-hints-left");
  const next = (ctx.hintLevel + 1) as 1 | 2 | 3;
  if (ctx.mode === "learning") return { allowed: true, level: next, reason: "ok", significant: false };

  // Realistic: a real interviewer asks what you have tried before giving anything, then gives small nudges.
  // Before they have written anything, a real interviewer asks what they have tried or are thinking.
  if (!ctx.facts.codeWritten && ctx.hintLevel === 0 && ctx.hintRequestsDenied === 0 && (ctx.phase === "clarification" || ctx.phase === "approach" || ctx.phase === "implementation")) {
    return none("ask-attempt-first");
  }
  if (next === 3 && kind !== "stuck") return none("realistic-limit");
  return { allowed: true, level: next, reason: "ok", significant: next === 3 };
}

/** The AI may offer (never force) a hint when the candidate keeps failing the tests. */
export function shouldOfferHint(ctx: PolicyContext): boolean {
  if (ctx.hintLevel >= 3 || !ctx.sharing) return false;
  return ctx.facts.consecutiveFailingRuns >= (ctx.mode === "learning" ? 2 : 4);
}

// -------------------------------------------------------------------------------------- which events

export interface Gate {
  call: boolean;
  why: string;
}

/**
 * Decide whether an event is worth a request. Most are. Test runs usually are not: a real interviewer
 * does not comment on every run, and not every run needs a model call.
 */
export function shouldCallModel(event: EngineEvent, ctx: PolicyContext, prev: Facts): Gate {
  switch (event.type) {
    case "test_run": {
      if (!ctx.sharing) return { call: false, why: "workspace not shared, nothing the interviewer may react to" };
      const f = ctx.facts;
      const justPassedAll = lastRunPassedAll(f) && !lastRunPassedAll(prev) && !prev.everAllPassed;
      if (justPassedAll) return { call: true, why: "first time every test passed" };
      if (ctx.mode === "realistic") {
        const n = f.consecutiveFailingRuns;
        return n >= 3 && n % 3 === 0 ? { call: true, why: "several failing runs in a row" } : { call: false, why: "a real interviewer stays quiet during testing" };
      }
      const changed = lastRunPassedAll(f) !== lastRunPassedAll(prev);
      if (f.testRuns === 1) return { call: true, why: "first test run" };
      if (changed) return { call: true, why: "result changed" };
      if (f.consecutiveFailingRuns >= 2 && f.consecutiveFailingRuns % 2 === 0) return { call: true, why: "still failing" };
      return { call: false, why: "nothing new" };
    }
    case "idle_checkin":
      return { call: true, why: "quiet for a long time" };
    default:
      return { call: true, why: event.type };
  }
}

export interface IdleInput {
  mode: InterviewMode;
  phase: InterviewPhase;
  idleMs: number;
  sinceLastCheckInMs: number | null;
  /** The interviewer is talking or a request is in flight */
  busy: boolean;
}

/**
 * Long, deliberate silences are normal in an interview: candidates are thinking. Check in only after a
 * long quiet spell, in the phases where they are working, and not again soon after.
 */
export function idleCheckInDue(i: IdleInput): boolean {
  if (i.busy) return false;
  if (!["clarification", "approach", "implementation", "testing"].includes(i.phase)) return false;
  const threshold = i.mode === "learning" ? 3 * 60_000 : 6 * 60_000;
  if (i.idleMs < threshold) return false;
  return i.sinceLastCheckInMs === null || i.sinceLastCheckInMs >= 8 * 60_000;
}

/** How long to wait after the candidate stops speaking before treating it as a finished answer. */
export function silenceBeforeSendingMs(phase: InterviewPhase): number {
  switch (phase) {
    case "approach":
    case "complexity":
      return 3500; // explanations come in long stretches with pauses to think
    case "clarification":
    case "followups":
    case "experience":
      return 2600;
    default:
      return 2000;
  }
}

export const lastPhase = PHASES[PHASES.length - 1];
export { defaultNext, visited };
