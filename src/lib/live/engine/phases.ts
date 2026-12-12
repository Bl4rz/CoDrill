// The interview state machine: eleven phases, who may move to which, and how the time is shared.
// Pure data and functions. No network, no React, so the client and the server use the very same rules.

export const PHASES = [
  "introduction",
  "experience",
  "presentation",
  "clarification",
  "approach",
  "implementation",
  "testing",
  "complexity",
  "followups",
  "candidate_questions",
  "completion",
] as const;
export type InterviewPhase = (typeof PHASES)[number];

export interface PhaseInfo {
  label: string;
  /** What the interviewer is trying to get done in this phase */
  goal: string;
  /** What the candidate is expected to be doing */
  candidateDoes: string;
  /** Share of the whole interview this phase should take. All shares add up to 1. */
  share: number;
}

export const PHASE_INFO: Record<InterviewPhase, PhaseInfo> = {
  introduction: {
    label: "Introduction",
    goal: "Greet the candidate, say who you are and how the interview will run, and check they are ready.",
    candidateDoes: "Says hello and confirms they are ready.",
    share: 0.03,
  },
  experience: {
    label: "Experience",
    goal: "Learn briefly about their experience and how comfortable they are with the language, so you can calibrate. Keep it conversational and short.",
    candidateDoes: "Describes their background and what they would like to practise.",
    share: 0.05,
  },
  presentation: {
    label: "Problem",
    goal: "Present the problem in one or two plain sentences, point to the full statement on screen, and invite questions. Do not read it all aloud.",
    candidateDoes: "Reads the problem.",
    share: 0.03,
  },
  clarification: {
    label: "Clarify",
    goal: "Answer their clarifying questions truthfully using the notes you have. If they ask nothing, check that edge cases and inputs are clear to them.",
    candidateDoes: "Asks about inputs, edge cases and expectations.",
    share: 0.07,
  },
  approach: {
    label: "Approach",
    goal: "Have them explain their plan before coding: the idea, the data structures and why. Probe the reasoning and the edge cases.",
    candidateDoes: "Explains how they would solve it.",
    share: 0.12,
  },
  implementation: {
    label: "Code",
    goal: "Let them write the solution. Stay quiet while they work; answer questions and react only when it helps.",
    candidateDoes: "Writes code and thinks aloud.",
    share: 0.33,
  },
  testing: {
    label: "Test",
    goal: "Have them run and reason about tests, find failures and fix them. Distinguish what the test results show from what they assume.",
    candidateDoes: "Runs tests, reads failures and debugs.",
    share: 0.13,
  },
  complexity: {
    label: "Complexity",
    goal: "Ask for time and space complexity and why. Probe whether they can justify it.",
    candidateDoes: "Analyses the running time and memory use.",
    share: 0.08,
  },
  followups: {
    label: "Follow-ups",
    goal: "Ask a follow-up that extends the problem (scale, a variation, a trade-off) and, when there is one, a question about the role.",
    candidateDoes: "Answers follow-up questions.",
    share: 0.09,
  },
  candidate_questions: {
    label: "Your questions",
    goal: "Invite their questions. Answer honestly and in general terms. Do not invent facts about any company or role.",
    candidateDoes: "Asks the interviewer questions.",
    share: 0.05,
  },
  completion: {
    label: "Wrap-up",
    goal: "Thank them, say the interview is over and that feedback is ready. Ask nothing new.",
    candidateDoes: "Finishes.",
    share: 0.02,
  },
};

export const phaseIndex = (p: InterviewPhase) => PHASES.indexOf(p);
export const isPhase = (x: unknown): x is InterviewPhase => typeof x === "string" && (PHASES as readonly string[]).includes(x);

/** Where each phase may go next. Mostly forward; a few steps back are allowed when the candidate rethinks or fixes something. */
const NEXT: Record<InterviewPhase, InterviewPhase[]> = {
  introduction: ["experience", "presentation"],
  experience: ["presentation"],
  presentation: ["clarification", "approach"],
  clarification: ["approach", "implementation"],
  approach: ["clarification", "implementation"],
  implementation: ["testing", "approach", "complexity"],
  testing: ["implementation", "complexity"],
  complexity: ["followups", "implementation", "testing"],
  followups: ["candidate_questions", "complexity"],
  candidate_questions: ["completion", "followups"],
  completion: [],
};

export function isAllowedTransition(from: InterviewPhase, to: InterviewPhase): boolean {
  return from === to || NEXT[from].includes(to);
}

/** The phase that normally comes after this one. */
export function defaultNext(phase: InterviewPhase): InterviewPhase | null {
  const i = phaseIndex(phase);
  return i < PHASES.length - 1 ? PHASES[i + 1] : null;
}

/** How far through the interview this phase should end, as a fraction (0 to 1). */
export function budgetEnd(phase: InterviewPhase): number {
  let total = 0;
  for (const p of PHASES) {
    total += PHASE_INFO[p].share;
    if (p === phase) break;
  }
  return Math.min(1, total);
}
