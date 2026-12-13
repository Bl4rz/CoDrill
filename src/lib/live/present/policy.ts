// What the interviewer may put on the shared panel right now. Decided by the rules, not by the model.
//
// Learning mode: a demonstration can be introduced when it helps. Unprompted, only ones that fit the problem. If
// the candidate asked to have something explained or shown, anything in the library.
// Realistic mode: it is a simulation of a real interview, so no teaching material during it (that appears on the
// summary afterwards). Switching between the code editor and the whiteboard is still allowed, as in a real call.
import type { InterviewPhase } from "../engine/phases";
import { VISUAL_IDS, VISUALS, type VisualId } from "../engine/visuals";
import { CODE_EXAMPLES } from "./codeExamples";
import { availableResources, type TopicId } from "./resources";
import type { PresentAction } from "./actions";

export const WORKSPACE_PHASES: InterviewPhase[] = ["clarification", "approach", "implementation", "testing", "complexity", "followups"];
export const TEACHING_PHASES: InterviewPhase[] = ["approach", "implementation", "testing", "complexity", "followups"];

/** The words used in problems.ts, mapped to the library's topics. */
const TOPIC_WORDS: [RegExp, TopicId][] = [
  [/hash|dictionar/i, "hash-maps"],
  [/sliding window|off-by-one/i, "sliding-window"],
  [/two pointers|loop invariant/i, "two-pointers"],
  [/queue|stack\b|bracket|parenthes/i, "stacks-queues"],
  [/complexity/i, "complexity"],
  [/sort/i, "sorting"],
  [/binary search/i, "binary-search"],
  [/linked list/i, "linked-lists"],
  [/recurs/i, "recursion"],
];

export function topicsForProblem(problemTopics: string[]): TopicId[] {
  const out = new Set<TopicId>();
  for (const t of problemTopics) for (const [re, id] of TOPIC_WORDS) if (re.test(t)) out.add(id);
  return [...out];
}

export interface PresentContext {
  mode: "learning" | "realistic";
  phase: InterviewPhase;
  /** Set when the candidate asked for help this turn */
  helpKind: "hint" | "stuck" | "explain" | "example" | null;
  problemId: string;
  problemTopics: string[];
  /** Visual ids the rubric says fit this problem */
  rubricVisuals: VisualId[];
}

export interface PresentAllowance {
  workspace: boolean;
  visuals: VisualId[];
  videos: string[];
  images: string[];
  examples: string[];
  /** True when the candidate asked, so the whole library is open */
  asked: boolean;
}

export const NOTHING: PresentAllowance = { workspace: false, visuals: [], videos: [], images: [], examples: [], asked: false };

export function presentAllowance(ctx: PresentContext): PresentAllowance {
  const workspace = WORKSPACE_PHASES.includes(ctx.phase);
  if (ctx.mode === "realistic") return { ...NOTHING, workspace };

  const asked = ctx.helpKind === "explain" || ctx.helpKind === "example";
  const teaching = asked || TEACHING_PHASES.includes(ctx.phase);
  if (!teaching) return { ...NOTHING, workspace };

  const topics = new Set(topicsForProblem(ctx.problemTopics));
  const fits = (topic: TopicId) => asked || topics.has(topic);
  const visuals = VISUAL_IDS.filter((id) => (asked ? true : ctx.rubricVisuals.includes(id) || fits(VISUALS[id].topic)));
  return {
    workspace,
    visuals,
    videos: availableResources("video").filter((r) => fits(r.topic)).map((r) => r.id),
    images: availableResources("image").filter((r) => fits(r.topic)).map((r) => r.id),
    // Never an example that is the answer to the problem being interviewed.
    examples: CODE_EXAMPLES.filter((e) => fits(e.topic) && !e.solves.includes(ctx.problemId)).map((e) => e.id),
    asked,
  };
}

export type PresentCheck = { ok: true } | { ok: false; reason: string };

export function checkPresent(a: PresentAction, allow: PresentAllowance): PresentCheck {
  switch (a.kind) {
    case "close":
      return { ok: true };
    case "workspace":
      return allow.workspace ? { ok: true } : { ok: false, reason: "workspace-not-allowed" };
    case "visual":
      return allow.visuals.includes(a.id) ? { ok: true } : { ok: false, reason: "visual-not-allowed" };
    case "video":
      return allow.videos.includes(a.id) ? { ok: true } : { ok: false, reason: "video-not-allowed" };
    case "image":
      return allow.images.includes(a.id) ? { ok: true } : { ok: false, reason: "image-not-allowed" };
    case "code_example":
      return allow.examples.includes(a.id) ? { ok: true } : { ok: false, reason: "example-not-allowed" };
  }
}

/** Where to send a candidate after a realistic interview: what fits what they just worked on. */
export function studyListForProblem(problemTopics: string[], problemId: string) {
  const topics = new Set(topicsForProblem(problemTopics));
  return {
    visuals: VISUAL_IDS.filter((id) => topics.has(VISUALS[id].topic)),
    videos: availableResources("video").filter((r) => topics.has(r.topic)),
    examples: CODE_EXAMPLES.filter((e) => topics.has(e.topic) && !e.solves.includes(problemId)),
  };
}
