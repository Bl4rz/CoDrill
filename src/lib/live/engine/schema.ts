// The validated shapes: what the browser sends for a turn, and what the model must send back. Everything
// the model returns is parsed here before anything else touches it. Anything outside the shape is rejected.
import { z } from "zod";
import { settingsSchema, workspaceSchema } from "../schemas";
import { PHASES, type InterviewPhase } from "./phases";
import { CRITERIA, RATINGS } from "./state";
import { PRESENT_KINDS, type PresentAction } from "../present/actions";
import { EVENT_TYPES } from "./events";

export const NEXT_ACTIONS = [
  "wait_for_candidate", // say something short and let them think or work
  "ask_followup", // a question for them to answer
  "clarify_requirement", // answered a clarifying question
  "present_problem",
  "prompt_to_code",
  "prompt_to_test",
  "probe_complexity",
  "give_hint",
  "explain_concept", // learning mode
  "move_to_next_phase",
  "wrap_up",
] as const;
export type NextAction = (typeof NEXT_ACTIONS)[number];

const phaseEnum = z.enum(PHASES as unknown as [InterviewPhase, ...InterviewPhase[]]);

// ------------------------------------------------------------------------------------- what the model returns

export const observationSchema = z.object({
  criterion: z.enum(CRITERIA),
  rating: z.enum(RATINGS),
  evidence: z.enum(["observed", "inferred"]),
  note: z.string().trim().min(1).max(220),
});

export const modelOutputSchema = z.object({
  message: z.string().trim().min(1).max(900),
  phase: phaseEnum,
  nextAction: z.enum(NEXT_ACTIONS),
  /** Shape-checked separately (present/actions.ts), so a bad one is dropped without costing the whole turn */
  present: z.unknown().optional(),
  observations: z.array(observationSchema).max(5).default([]),
  summary: z.string().trim().max(1200),
});
export type ModelOutput = z.infer<typeof modelOutputSchema>;

/** The same shape as a JSON schema, which is what each provider's tool or function calling takes. */
export const MODEL_OUTPUT_TOOL = {
  name: "submit_interviewer_turn",
  description: "Submit what you say next, the interview phase you are in, and your assessment notes.",
  parameters: {
    type: "object",
    properties: {
      message: { type: "string", description: "What you say out loud. Plain spoken sentences, at most three. No markdown and no code." },
      phase: { type: "string", enum: [...PHASES], description: "The phase the interview is in after your message." },
      nextAction: { type: "string", enum: [...NEXT_ACTIONS], description: "What you expect to happen next." },
      present: {
        type: ["object", "null"],
        description: "Optionally put ONE thing on the shared panel, only from the list you were given this turn, with ids exactly as listed. Otherwise null. Never write a link or other text here.",
        properties: {
          kind: { type: "string", enum: [...PRESENT_KINDS] },
          view: { type: ["string", "null"], enum: ["code", "whiteboard", null], description: "Only for kind=workspace" },
          id: { type: ["string", "null"], description: "For visual, video, image and code_example: the id from the list" },
        },
        required: ["kind"],
        additionalProperties: false,
      },
      observations: {
        type: "array",
        maxItems: 5,
        description: "Short assessment notes about the candidate from this turn. Empty if there is nothing new to note.",
        items: {
          type: "object",
          properties: {
            criterion: { type: "string", enum: [...CRITERIA] },
            rating: { type: "string", enum: [...RATINGS] },
            evidence: { type: "string", enum: ["observed", "inferred"], description: "observed = directly seen or said or shown by a test run. inferred = your judgement about their understanding or intent." },
            note: { type: "string", description: "One short sentence." },
          },
          required: ["criterion", "rating", "evidence", "note"],
          additionalProperties: false,
        },
      },
      summary: { type: "string", description: "Your updated compact memory of the whole interview so far (under 900 characters): what was asked, what they said, decisions made, open questions." },
    },
    required: ["message", "phase", "nextAction", "summary"],
    additionalProperties: false,
  },
} as const;

// ------------------------------------------------------------------------------------ what the browser sends

const factsSchema = z.object({
  testRuns: z.number().int().min(0).max(1000),
  scriptRuns: z.number().int().min(0).max(1000),
  last: z
    .object({
      kind: z.enum(["tests", "script"]),
      at: z.number(),
      passed: z.number().int().min(0).max(100),
      total: z.number().int().min(0).max(100),
      timedOut: z.boolean(),
      error: z.string().max(2000).nullable(),
      stdout: z.string().max(2000),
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
  bestPassed: z.number().int().min(0).max(100),
  everAllPassed: z.boolean(),
  consecutiveFailingRuns: z.number().int().min(0).max(1000),
  codeWritten: z.boolean(),
});

const eventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("session_start") }),
  z.object({ type: z.literal("candidate_response"), via: z.enum(["voice", "chat"]) }),
  z.object({ type: z.literal("explanation_submitted") }),
  z.object({ type: z.literal("test_run") }),
  z.object({ type: z.literal("help_requested"), kind: z.enum(["hint", "stuck", "explain", "example"]) }),
  z.object({ type: z.literal("phase_transition"), to: phaseEnum, reason: z.enum(["candidate", "time", "engine"]) }),
  z.object({ type: z.literal("followup") }),
  z.object({ type: z.literal("idle_checkin") }),
  z.object({ type: z.literal("time_warning") }),
  z.object({ type: z.literal("time_up") }),
]);

export const engineTurnSchema = z.object({
  settings: settingsSchema,
  problemId: z.string().max(80),
  event: eventSchema,
  /** The candidate's latest words, for responses and explanations (and optionally with a help request) */
  message: z.string().max(3000).optional(),
  engine: z.object({
    phase: phaseEnum,
    phaseElapsedSeconds: z.number().int().min(0).max(8 * 3600),
    phaseTurns: z.number().int().min(0).max(200),
    visited: z.array(phaseEnum).max(60),
    hintLevel: z.number().int().min(0).max(3),
    hintRequestsDenied: z.number().int().min(0).max(20),
    summary: z.string().max(1200),
    followupsAsked: z.number().int().min(0).max(20),
    experienceNote: z.string().max(400).nullable(),
    turns: z.number().int().min(0).max(500),
  }),
  /** Only the last few messages: older ones live in the summary */
  recent: z.array(z.object({ speaker: z.enum(["interviewer", "candidate", "system"]), text: z.string().max(1500) })).max(8),
  facts: factsSchema,
  /** null while the workspace is not shared, and then the interviewer sees no code and no results at all */
  workspace: workspaceSchema.nullable(),
  elapsedSeconds: z.number().int().min(0).max(8 * 3600),
  remainingSeconds: z.number().int().min(0).max(8 * 3600),
  idleSeconds: z.number().int().min(0).max(8 * 3600).optional(),
});
export type EngineTurnRequest = z.infer<typeof engineTurnSchema>;

// -------------------------------------------------------------------------------------- what comes back

export interface TurnResult {
  message: string;
  /** The phase after reconciling the model's proposal with the rules */
  phase: InterviewPhase;
  proposedPhase: InterviewPhase;
  transition: { from: InterviewPhase; to: InterviewPhase; reason: string } | null;
  nextAction: NextAction;
  /** A validated, allowed action for the shared panel, or null */
  present: PresentAction | null;
  observations: z.infer<typeof observationSchema>[];
  summary: string;
  /** Decided by the rules, not the model: what hint level this turn used (0 = none) */
  hintLevel: 0 | 1 | 2 | 3;
  hintDenied: boolean;
  /** Set when the model's output could not be used and a plainer answer was given instead */
  degraded: boolean;
  /** What the safety checks did to the reply, for the log and the tests */
  guards: string[];
  followupConsumed: boolean;
  /** How many model calls this turn used (1 normally; more when a reply was repaired) */
  calls: number;
}

export { EVENT_TYPES };
