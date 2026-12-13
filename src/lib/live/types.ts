// Shared types for Codrill Live, the realistic remote-interview mode. Pure types and
// constants: safe to import from both the browser and API routes.

export const INTERVIEW_MODES = ["learning", "realistic"] as const;
export type InterviewMode = (typeof INTERVIEW_MODES)[number];

export const INTERVIEW_TYPES = ["algorithms", "debugging", "practical"] as const;
export type InterviewType = (typeof INTERVIEW_TYPES)[number];

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DURATIONS = [20, 30, 45] as const;
export type DurationMinutes = (typeof DURATIONS)[number];

export const JOB_LEVELS = ["none", "intern", "junior", "mid", "senior"] as const;
export type JobLevel = (typeof JOB_LEVELS)[number];

/** Only Python can be executed (in the browser, via Pyodide). The rest are listed so the lobby can say so. */
export const LANGUAGES = [
  { id: "python", label: "Python", runnable: true },
  { id: "javascript", label: "JavaScript", runnable: false },
  { id: "java", label: "Java", runnable: false },
] as const;
export type LanguageId = (typeof LANGUAGES)[number]["id"];

export const MODE_INFO: Record<InterviewMode, { label: string; blurb: string }> = {
  learning: {
    label: "Learning mode",
    blurb: "A supportive interviewer. Ask for hints, get feedback as you go, and hear why an approach works.",
  },
  realistic: {
    label: "Realistic interview",
    blurb: "A professional interviewer who won't confirm answers or give hints unless you are truly stuck.",
  },
};

export const TYPE_INFO: Record<InterviewType, { label: string; blurb: string }> = {
  algorithms: { label: "Algorithms and data structures", blurb: "Write a function, then talk through its complexity." },
  debugging: { label: "Debugging", blurb: "Find and fix what is wrong in existing code." },
  practical: { label: "Practical coding", blurb: "Everyday data and string handling, with edge cases." },
};

/** "match" lets Codrill choose the problem that best fits the job posting the candidate added. */
export type TypeChoice = InterviewType | "match";

/** What was learned from a job posting the candidate chose. Only used to tailor the practice interview. */
export interface JobContext {
  roleTitle: string;
  seniority: string;
  techStack: string[];
  focusAreas: string[];
  /** Role-specific discussion questions the interviewer asks, one at a time */
  questions: string[];
}

export interface LiveSettings {
  mode: InterviewMode;
  type: TypeChoice;
  language: LanguageId;
  difficulty: Difficulty;
  durationMinutes: DurationMinutes;
  jobLevel: JobLevel;
  /** Set when the candidate added a job posting; absent otherwise */
  job?: JobContext | null;
}

export const DEFAULT_SETTINGS: LiveSettings = {
  mode: "learning",
  type: "algorithms",
  language: "python",
  difficulty: "easy",
  durationMinutes: 30,
  jobLevel: "none",
};

export interface ProblemTest {
  /** Positional arguments passed to the function. JSON values only. */
  args: unknown[];
  expected: unknown;
}

export interface LiveProblem {
  id: string;
  type: InterviewType;
  difficulty: Difficulty;
  title: string;
  /** Plain text. Paragraphs are separated by blank lines. */
  statement: string;
  examples: { input: string; output: string; explanation?: string }[];
  constraints: string[];
  functionName: string;
  starterCode: string;
  tests: ProblemTest[];
  hints: string[];
  topics: string[];
}

export interface TestResult {
  index: number;
  passed: boolean;
  /** JSON text of what the function returned, when it returned */
  actual: string | null;
  error: string | null;
  ms: number;
}

export interface RunResult {
  kind: "script" | "tests";
  ok: boolean;
  /** Printed output, capped */
  stdout: string;
  /** A traceback or setup error, when the code itself failed */
  error: string | null;
  timedOut: boolean;
  tests: TestResult[];
  ms: number;
  at: number;
}

import type { EngineState } from "./engine/state";
import type { Facts } from "./engine/facts";
import type { PresentAction } from "./present/actions";

export type Speaker = "interviewer" | "candidate" | "system";

export interface ChatMessage {
  id: string;
  speaker: Speaker;
  text: string;
  at: number;
  /** How a candidate message was entered */
  via?: "voice" | "chat";
  /** What the interviewer put on the shared panel with this message: a validated action naming something in the registries (present/actions.ts) */
  present?: PresentAction;
}

/** What the interviewer is allowed to know about the editor. Only exists while the workspace is shared. */
export interface WorkspaceSnapshot {
  language: LanguageId;
  code: string;
  /** A short description of what changed since the last time the interviewer looked */
  changes: string | null;
  lastRun: {
    kind: "script" | "tests";
    passed: number;
    total: number;
    error: string | null;
    stdout: string;
    timedOut: boolean;
    failures: { index: number; args: string; expected: string; actual: string | null; error: string | null }[];
  } | null;
}

export type Stroke = { color: string; width: number; points: [number, number][]; erase?: boolean };

export interface LiveSession {
  version: 1;
  id: string;
  settings: LiveSettings;
  problemId: string;
  startedAt: number;
  /** Which hints have been given, by index in the problem's hint list */
  hintsUsed: number[];
  /** How many of the job's discussion questions the interviewer has asked so far (older sessions; the engine tracks this now) */
  questionsAsked?: number;
  /** The interview engine's state: phase, hint level, memory, assessment notes. Absent in sessions saved before it existed. */
  engine?: EngineState;
  /** What the system has verified about the candidate's runs. Absent in older sessions. */
  facts?: Facts;
  messages: ChatMessage[];
  code: string;
  sharing: boolean;
  runs: { at: number; kind: "script" | "tests"; passed: number; total: number }[];
  strokes: Stroke[];
  status: "active" | "ended";
  endedAt: number | null;
  updatedAt: number;
}
