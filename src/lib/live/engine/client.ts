// The browser's half of the engine, as pure functions: turning the session into a request, and folding a
// reply back into the engine state. The React hook only wires these to the screen, so all of it can be
// tested without one.
import { getProblem } from "../problems";
import type { ChatMessage, LiveProblem, LiveSession } from "../types";
import { emptyFacts, lastRunForWorkspace, type Facts } from "./facts";
import type { EngineEvent } from "./events";
import { fractions, deterministicTransition, type PolicyContext } from "./policy";
import { PHASES, type InterviewPhase } from "./phases";
import { addObservations, enterPhase, initialEngine, type EngineState } from "./state";
import type { EngineTurnRequest } from "./schema";
import { summarizeChanges } from "../prompt";

/** The shape of a successful /api/live/turn response. */
export interface ClientTurnResult {
  message: string;
  phase: InterviewPhase;
  transition: { from: InterviewPhase; to: InterviewPhase; reason: string } | null;
  nextAction: string;
  /** Re-validated by the browser before use */
  present: unknown;
  observations: { criterion: string; rating: string; evidence: string; note: string }[];
  summary: string;
  hintLevel: 0 | 1 | 2 | 3;
  hintDenied: boolean;
  followupConsumed: boolean;
  degraded: boolean;
}

/** Sessions saved before the engine existed get a sensible starting state. */
export function hydrateSession(s: LiveSession, now = Date.now()): LiveSession {
  if (s.engine && s.facts) return s;
  const engine = s.engine ?? initialEngine(s.startedAt);
  let phase: InterviewPhase = engine.phase;
  if (!s.engine && s.messages.length > 0) {
    const p = getProblem(s.problemId);
    phase = p && s.code.trim() !== p.starterCode.trim() ? "implementation" : "approach";
  }
  const hydrated = phase === engine.phase ? engine : { ...enterPhase(engine, phase, "resumed", now), lastActivityAt: now };
  return {
    ...s,
    engine: { ...hydrated, hintLevel: Math.min(3, s.hintsUsed.length) as EngineState["hintLevel"], followupsAsked: s.questionsAsked ?? hydrated.followupsAsked },
    facts: s.facts ?? emptyFacts(),
  };
}

export function policyContextFor(s: LiveSession, now: number): PolicyContext {
  const engine = s.engine!;
  const durationMs = s.settings.durationMinutes * 60_000;
  const f = fractions(now - s.startedAt, durationMs);
  return {
    mode: s.settings.mode,
    phase: engine.phase,
    history: engine.history,
    facts: s.facts ?? emptyFacts(),
    elapsedFrac: f.elapsedFrac,
    remainingFrac: f.remainingFrac,
    timeUp: f.timeUp,
    sharing: s.sharing,
    hintLevel: engine.hintLevel,
    hintRequestsDenied: engine.hintRequestsDenied,
    phaseTurns: engine.phaseTurns,
  };
}

/**
 * Apply a change that needs no model: a test run moves them into testing; a full pass moves them on. Returns the
 * state unchanged when nothing applies. The move is recorded with its reason.
 */
export function applyLocalEvent(s: LiveSession, event: EngineEvent, now: number): LiveSession {
  const engine = s.engine!;
  const move = deterministicTransition(event, policyContextFor(s, now));
  if (!move || move.to === engine.phase) return s;
  return { ...s, engine: enterPhase(engine, move.to, move.reason, now) };
}

/** What to send. `recent` is the last few messages, without the one being answered (it travels as `message`). */
export function buildTurnRequest(input: {
  session: LiveSession;
  event: EngineEvent;
  message?: string;
  code: string;
  lastSeenCode: string | null;
  now: number;
  idleSeconds?: number;
}): { request: Omit<EngineTurnRequest, "settings"> & { settings: LiveSession["settings"] }; seenCode: string | null } {
  const { session: s, event, now } = input;
  const engine = s.engine!;
  const facts = s.facts ?? emptyFacts();
  const durationS = s.settings.durationMinutes * 60;
  const elapsedS = Math.max(0, Math.round((now - s.startedAt) / 1000));

  let recent = s.messages.slice(-7);
  const last = recent[recent.length - 1];
  if (input.message && last && last.speaker === "candidate" && last.text === input.message) recent = recent.slice(0, -1);
  recent = recent.slice(-6);

  const shared = s.sharing;
  const workspace = shared
    ? {
        language: s.settings.language,
        code: input.code.slice(0, 8000),
        changes: summarizeChanges(input.lastSeenCode, input.code),
        lastRun: lastRunForWorkspace(facts),
      }
    : null;

  return {
    request: {
      settings: s.settings,
      problemId: s.problemId,
      event,
      message: input.message?.slice(0, 3000),
      engine: {
        phase: engine.phase,
        phaseElapsedSeconds: Math.max(0, Math.round((now - engine.phaseStartedAt) / 1000)),
        phaseTurns: engine.phaseTurns,
        visited: [...new Set(engine.history.map((h) => h.phase))],
        hintLevel: engine.hintLevel,
        hintRequestsDenied: engine.hintRequestsDenied,
        summary: engine.summary,
        followupsAsked: engine.followupsAsked,
        experienceNote: engine.experienceNote,
        turns: engine.turns,
      },
      recent: recent.map((m: ChatMessage) => ({ speaker: m.speaker, text: m.text.slice(0, 1500) })),
      facts,
      workspace,
      elapsedSeconds: Math.min(elapsedS, 8 * 3600),
      remainingSeconds: Math.max(0, Math.min(durationS - elapsedS, 8 * 3600)),
      idleSeconds: input.idleSeconds,
    },
    seenCode: shared ? input.code : input.lastSeenCode,
  };
}

/** Fold the interviewer's reply into the engine state. */
export function applyTurnResult(state: EngineState, result: ClientTurnResult, now: number): EngineState {
  let s: EngineState = { ...state, turns: state.turns + 1, summary: result.summary || state.summary };
  if (result.phase !== s.phase) s = enterPhase(s, result.phase, result.transition?.reason ?? "interviewer", now);
  s = { ...s, phaseTurns: s.phaseTurns + 1 };
  if (result.hintLevel > 0) s = { ...s, hintLevel: Math.max(s.hintLevel, result.hintLevel) as EngineState["hintLevel"], hintRequestsDenied: 0 };
  else if (result.hintDenied) s = { ...s, hintRequestsDenied: s.hintRequestsDenied + 1 };
  if (result.followupConsumed) s = { ...s, followupsAsked: s.followupsAsked + 1 };
  const obs = result.observations
    .filter((o): o is { criterion: never; rating: never; evidence: never; note: string } => typeof o.note === "string")
    .map((o) => ({ criterion: o.criterion, rating: o.rating, evidence: o.evidence, note: o.note }));
  return addObservations(s, obs as never, now);
}

/** One line on the candidate's background, kept from what they say in the experience phase. */
export function noteExperience(state: EngineState, text: string): EngineState {
  if (state.phase !== "experience") return state;
  const joined = [state.experienceNote, text.replace(/\s+/g, " ").trim()].filter(Boolean).join(" ");
  return { ...state, experienceNote: joined.slice(0, 380) };
}

export const phaseNumber = (p: InterviewPhase) => PHASES.indexOf(p) + 1;
export type { LiveProblem, Facts };
