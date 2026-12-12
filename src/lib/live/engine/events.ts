// What can happen in an interview that is worth asking the AI about. Keystrokes are not on this list:
// typing changes the code locally and is only summarised the next time one of these events happens.
import type { InterviewPhase } from "./phases";

export type HelpKind = "hint" | "stuck" | "explain" | "example";

export type EngineEvent =
  | { type: "session_start" }
  /** A finished spoken or typed answer (speech is grouped until the candidate pauses) */
  | { type: "candidate_response"; via: "voice" | "chat" }
  /** The candidate pressed "I've explained my approach": their plan is complete and ready to be examined */
  | { type: "explanation_submitted" }
  /** Tests were run. Whether this reaches the AI is decided by policy.shouldCallModel. */
  | { type: "test_run" }
  | { type: "help_requested"; kind: HelpKind }
  /** Move on: the candidate asked, or the clock forced it */
  | { type: "phase_transition"; to: InterviewPhase; reason: "candidate" | "time" | "engine" }
  /** Ask the next follow-up or role question */
  | { type: "followup" }
  | { type: "idle_checkin" }
  | { type: "time_warning" }
  | { type: "time_up" };

export type EventType = EngineEvent["type"];
export const EVENT_TYPES: EventType[] = [
  "session_start",
  "candidate_response",
  "explanation_submitted",
  "test_run",
  "help_requested",
  "phase_transition",
  "followup",
  "idle_checkin",
  "time_warning",
  "time_up",
];
