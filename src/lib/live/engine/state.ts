// The engine's state. It lives in the browser (and is saved with the session), and a compact slice of it
// travels with each turn, so the server stays stateless but the interview is stateful.
import { PHASES, type InterviewPhase } from "./phases";

export const CRITERIA = [
  "communication",
  "clarification",
  "problem_solving",
  "data_structures",
  "correctness",
  "testing",
  "debugging",
  "complexity",
  "code_quality",
  "collaboration",
] as const;
export type Criterion = (typeof CRITERIA)[number];

export const CRITERION_LABEL: Record<Criterion, string> = {
  communication: "Communication",
  clarification: "Clarifying the problem",
  problem_solving: "Problem solving",
  data_structures: "Data structure choices",
  correctness: "Correctness",
  testing: "Testing",
  debugging: "Debugging",
  complexity: "Complexity analysis",
  code_quality: "Code quality",
  collaboration: "Working with the interviewer",
};

export const RATINGS = ["strong", "ok", "weak", "unknown"] as const;
export type Rating = (typeof RATINGS)[number];

/** `observed` = seen directly (what they said, what a test run showed). `inferred` = a judgement about their intent or understanding. */
export type Evidence = "observed" | "inferred";

export interface Observation {
  id: string;
  at: number;
  phase: InterviewPhase;
  criterion: Criterion;
  rating: Rating;
  evidence: Evidence;
  note: string;
}

export interface PhaseVisit {
  phase: InterviewPhase;
  at: number;
  reason: string;
}

export type HintLevel = 0 | 1 | 2 | 3;

export interface EngineState {
  phase: InterviewPhase;
  phaseStartedAt: number;
  /** How many interviewer turns have happened in this phase, counting the one that moved into it */
  phaseTurns: number;
  history: PhaseVisit[];
  hintLevel: HintLevel;
  /** Hint requests turned down in a row (realistic mode asks what they have tried first) */
  hintRequestsDenied: number;
  /** Compact memory of the interview so far, written by the interviewer each turn */
  summary: string;
  observations: Observation[];
  followupsAsked: number;
  /** One line on the candidate's stated background and goals, from the experience phase */
  experienceNote: string | null;
  lastCheckInAt: number | null;
  /** Last time the candidate did something (typed, spoke, ran code). Kept locally; no request is made for it. */
  lastActivityAt: number;
  turns: number;
  flags: { timeWarned: boolean; timeUp: boolean };
}

const MAX_OBSERVATIONS = 40;
const MAX_HISTORY = 40;
export const MAX_SUMMARY_CHARS = 900;

export function initialEngine(now: number): EngineState {
  return {
    phase: "introduction",
    phaseStartedAt: now,
    phaseTurns: 0,
    history: [{ phase: "introduction", at: now, reason: "start" }],
    hintLevel: 0,
    hintRequestsDenied: 0,
    summary: "",
    observations: [],
    followupsAsked: 0,
    experienceNote: null,
    lastCheckInAt: null,
    lastActivityAt: now,
    turns: 0,
    flags: { timeWarned: false, timeUp: false },
  };
}

/** Move to a phase, recording why. A move to the phase it is already in changes nothing. */
export function enterPhase(state: EngineState, to: InterviewPhase, reason: string, now: number): EngineState {
  if (state.phase === to) return state;
  return {
    ...state,
    phase: to,
    phaseStartedAt: now,
    phaseTurns: 0,
    history: [...state.history, { phase: to, at: now, reason }].slice(-MAX_HISTORY),
  };
}

export const visited = (state: Pick<EngineState, "history">, phase: InterviewPhase) => state.history.some((h) => h.phase === phase);

export function addObservations(state: EngineState, items: Omit<Observation, "id" | "at" | "phase">[], now: number): EngineState {
  if (items.length === 0) return state;
  const added = items.map((o, i) => ({ ...o, id: `${now.toString(36)}-${i}-${Math.random().toString(36).slice(2, 6)}`, at: now, phase: state.phase }));
  return { ...state, observations: [...state.observations, ...added].slice(-MAX_OBSERVATIONS) };
}

/** The newest rating per criterion, for the summary screen. Observed evidence outranks inferred at the same recency. */
export function latestByCriterion(observations: Observation[]): Partial<Record<Criterion, Observation>> {
  const out: Partial<Record<Criterion, Observation>> = {};
  for (const o of observations) {
    if (o.rating === "unknown") continue;
    const cur = out[o.criterion];
    if (!cur || o.at >= cur.at) out[o.criterion] = o;
  }
  return out;
}

export const phaseCount = PHASES.length;
