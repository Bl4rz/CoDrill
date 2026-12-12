import { z } from "zod";
import { DIFFICULTIES, INTERVIEW_MODES, INTERVIEW_TYPES, JOB_LEVELS } from "./types";

// Request validation for the Live API routes. Everything a browser sends is clamped here:
// the candidate's text and code are untrusted and are only ever passed to the model as data.

const languageIds = ["python", "javascript", "java"] as const;

const shortText = (n: number) => z.string().trim().min(1).max(n);

/** A job the candidate added. Every field is clamped: it started as a pasted posting and was edited by a person. */
export const jobSchema = z.object({
  roleTitle: shortText(120),
  seniority: shortText(60),
  techStack: z.array(shortText(60)).max(15),
  focusAreas: z.array(shortText(80)).max(12),
  questions: z.array(shortText(400)).max(4),
});

export const settingsSchema = z.object({
  mode: z.enum(INTERVIEW_MODES),
  type: z.enum([...INTERVIEW_TYPES, "match"]),
  language: z.enum(languageIds),
  difficulty: z.enum(DIFFICULTIES),
  durationMinutes: z.union([z.literal(20), z.literal(30), z.literal(45)]),
  jobLevel: z.enum(JOB_LEVELS),
  job: jobSchema.nullable().optional(),
});

export const workspaceSchema = z.object({
  language: z.enum(languageIds),
  code: z.string().max(8000),
  changes: z.string().max(1500).nullable(),
  lastRun: z
    .object({
      kind: z.enum(["script", "tests"]),
      passed: z.number().int().min(0).max(100),
      total: z.number().int().min(0).max(100),
      error: z.string().max(2000).nullable(),
      stdout: z.string().max(2000),
      timedOut: z.boolean(),
      failures: z
        .array(
          z.object({
            index: z.number().int().min(0).max(100),
            args: z.string().max(400),
            expected: z.string().max(400),
            actual: z.string().max(400).nullable(),
            error: z.string().max(600).nullable(),
          }),
        )
        .max(5),
    })
    .nullable(),
});

const messageSchema = z.object({
  speaker: z.enum(["interviewer", "candidate", "system"]),
  text: z.string().max(1500),
});

export const TURN_EVENTS = ["start", "message", "run", "hint", "question", "timewarn", "wrapup"] as const;
export type TurnEvent = (typeof TURN_EVENTS)[number];

export const turnSchema = z.object({
  settings: settingsSchema,
  problemId: z.string().max(80),
  event: z.enum(TURN_EVENTS),
  message: z.string().max(2000).optional(),
  transcript: z.array(messageSchema).max(30),
  hintsUsed: z.array(z.number().int().min(0).max(10)).max(10),
  /** Which of the job's questions to ask next (for the "question" event) */
  questionIndex: z.number().int().min(0).max(10).optional(),
  elapsedSeconds: z.number().int().min(0).max(8 * 3600),
  /** null while the workspace is not shared: the interviewer then knows nothing about the editor */
  workspace: workspaceSchema.nullable(),
});
export type TurnRequest = z.infer<typeof turnSchema>;

export const feedbackSchema = z.object({
  settings: settingsSchema,
  problemId: z.string().max(80),
  transcript: z.array(messageSchema).max(60),
  hintsUsed: z.array(z.number().int().min(0).max(10)).max(10),
  elapsedSeconds: z.number().int().min(0).max(8 * 3600),
  finalCode: z.string().max(8000),
  testsPassed: z.number().int().min(0).max(100),
  testsTotal: z.number().int().min(0).max(100),
  runCount: z.number().int().min(0).max(500),
  questionsAsked: z.number().int().min(0).max(10).optional(),
  sharedWorkspace: z.boolean(),
});
export type FeedbackRequest = z.infer<typeof feedbackSchema>;

export interface LiveFeedback {
  summary: string;
  strengths: string[];
  improvements: string[];
  scores: { problemSolving: number; coding: number; communication: number };
  nextStep: string;
}
