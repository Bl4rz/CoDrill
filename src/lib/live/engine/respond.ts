// One turn of the interview, server side. It takes the browser's description of what happened, asks the
// model what to say, and then does not trust the answer: it validates the shape, repairs or degrades if the
// shape is wrong, checks the message against the facts and the no-spoilers rule, lets the policy decide the
// phase and the hint, and only then returns something the candidate will see.
//
// Provider independent: it talks to an AiProvider (src/lib/ai) and never to a vendor SDK.
import { AiError, type AiProvider } from "@/lib/ai/types";
import { collapseRepeat, sanitizeReply } from "../prompt";
import type { LiveProblem } from "../types";
import { checkClaims, sanitizeClaims, type ClaimViolation, type Facts } from "./facts";
import { PHASE_INFO, type InterviewPhase } from "./phases";
import {
  fractions,
  hintDecision,
  reconcilePhase,
  shouldOfferHint,
  timePolicy,
  turnBudgetPolicy,
  type HintDecision,
  type PolicyContext,
} from "./policy";
import { engineSystemPrompt, engineTurnPrompt, type PromptDecisions } from "./prompt";
import type { ProblemRubric } from "./rubrics";
import { MODEL_OUTPUT_TOOL, modelOutputSchema, type EngineTurnRequest, type ModelOutput, type TurnResult } from "./schema";
import { MAX_SUMMARY_CHARS } from "./state";
import { parsePresent, type PresentAction } from "../present/actions";
import { checkPresent, presentAllowance } from "../present/policy";

export interface RespondOptions {
  provider: AiProvider;
  model?: string;
  maxOutputTokens: number;
  temperature?: number;
}

/** A safe, neutral thing to say when a reply had to be thrown away. It reveals and claims nothing. */
export function neutralProbe(phase: InterviewPhase): string {
  switch (phase) {
    case "introduction":
      return "Hi, I'm your interviewer today. Are you ready to get started?";
    case "experience":
      return "Tell me a little about your experience with the language you chose.";
    case "presentation":
      return "The problem is on the left. Take a moment to read it and tell me if anything is unclear.";
    case "clarification":
      return "What else would you want to know about the inputs before you start?";
    case "approach":
      return "Can you walk me through your thinking, and why you would choose that approach?";
    case "implementation":
      return "Okay. Go ahead.";
    case "testing":
      return "What are you seeing, and what do you plan to try next?";
    case "complexity":
      return "What would you say the time and space complexity is, and why?";
    case "followups":
      return "How do you think this would change as the input gets much larger?";
    case "candidate_questions":
      return "Do you have any questions for me?";
    case "completion":
      return "That's the end of our time. Thank you. Your feedback is ready.";
  }
}

const zodSummary = (error: { issues: { path: PropertyKey[]; message: string }[] }) =>
  error.issues
    .slice(0, 4)
    .map((i) => `${i.path.map(String).join(".") || "output"}: ${i.message}`)
    .join("; ");

function policyContext(req: EngineTurnRequest): PolicyContext {
  const total = req.elapsedSeconds + req.remainingSeconds;
  const f = fractions(req.elapsedSeconds * 1000, Math.max(1, total) * 1000);
  return {
    mode: req.settings.mode,
    phase: req.engine.phase,
    history: req.engine.visited.map((phase) => ({ phase, at: 0, reason: "" })),
    facts: req.facts as Facts,
    elapsedFrac: f.elapsedFrac,
    remainingFrac: f.remainingFrac,
    timeUp: req.remainingSeconds <= 0,
    sharing: req.workspace !== null,
    hintLevel: req.engine.hintLevel as PolicyContext["hintLevel"],
    hintRequestsDenied: req.engine.hintRequestsDenied,
    phaseTurns: req.engine.phaseTurns,
    endRequested: req.event.type === "time_up",
  };
}

/** Words that would hand over the approach, which the interviewer must not say first in a realistic interview. */
function leakedTerms(message: string, rubric: ProblemRubric, req: EngineTurnRequest, hintGiven: HintDecision | null): string[] {
  if (req.settings.mode !== "realistic") return [];
  // After they have a working solution, or after a significant hint, the approach is no longer a secret.
  if (req.facts.everAllPassed || (hintGiven?.allowed && (hintGiven.level ?? 0) >= 2) || req.engine.hintLevel >= 2) return [];
  if (["complexity", "followups", "candidate_questions", "completion"].includes(req.engine.phase)) return [];
  const said = [req.message ?? "", ...req.recent.filter((m) => m.speaker === "candidate").map((m) => m.text), req.engine.summary, req.workspace?.code ?? ""].join(" ").toLowerCase();
  const lower = message.toLowerCase();
  return rubric.answerTerms.filter((t) => lower.includes(t.toLowerCase()) && !said.includes(t.toLowerCase()));
}

interface Evaluation {
  message: string;
  claims: ClaimViolation[];
  leaks: string[];
}

export async function respondToTurn(req: EngineTurnRequest, problem: LiveProblem, rubric: ProblemRubric, opts: RespondOptions): Promise<TurnResult> {
  const ctx = policyContext(req);
  const guards: string[] = [];
  let calls = 0;

  // --- what the rules say before the model speaks
  const wanted = req.event.type === "phase_transition" ? req.event.to : null;
  let pre = reconcilePhase(req.engine.phase, wanted, ctx);
  // A phase that has used its exchanges is left by the rules (unless the clock or the candidate already moved it).
  if (pre.phase === req.engine.phase && !wanted) {
    const spent = turnBudgetPolicy(ctx);
    if (spent) pre = { phase: spent.to, reason: `turns: ${spent.reason}` };
  }
  const turnCtx: PolicyContext = { ...ctx, phase: pre.phase };
  let transitionNote: string | null = null;
  if (wanted && pre.phase !== wanted) transitionNote = `They asked to move to ${PHASE_INFO[wanted].label}, but the rules say not yet (${pre.reason.replace(/^blocked: |^not allowed: /, "")}). Stay on the current topic and tell them gently what is needed first.`;
  else if (pre.reason.startsWith("time")) transitionNote = `The clock moved the interview to ${PHASE_INFO[pre.phase].label} (${pre.reason.replace("time: ", "")}). Make that transition natural, and your message must do the first job of that phase.`;
  else if (pre.reason.startsWith("turns")) transitionNote = `You have spent enough exchanges on ${PHASE_INFO[req.engine.phase].label}. The interview is now moving to ${PHASE_INFO[pre.phase].label}. Wrap up the previous topic in a few words, and your message must do the first job of the new phase.`;

  let hint: HintDecision | null = null;
  let hintText: string | null = null;
  if (req.event.type === "help_requested") {
    const k = req.event.kind;
    if (req.settings.mode === "learning" && (k === "explain" || k === "example")) hint = null;
    else {
      hint = hintDecision(turnCtx, k === "stuck" ? "stuck" : "hint");
      if (hint.allowed && hint.level) hintText = problem.hints[hint.level - 1] ?? null;
    }
  }

  const poolFollowups = [rubric.followUps[0], ...(req.settings.job?.questions ?? []), ...rubric.followUps.slice(1)].filter((q): q is string => !!q);
  const nextFollowup = ["followups", "complexity"].includes(pre.phase) ? (poolFollowups[req.engine.followupsAsked] ?? null) : null;

  const allowance = presentAllowance({
    mode: req.settings.mode,
    phase: pre.phase,
    helpKind: req.event.type === "help_requested" ? req.event.kind : null,
    problemId: problem.id,
    problemTopics: problem.topics,
    rubricVisuals: rubric.visuals,
  });

  const decisions: PromptDecisions = {
    phase: pre.phase,
    transitionNote,
    hint,
    hintText,
    offerHint: !(req.event.type === "help_requested") && shouldOfferHint(turnCtx),
    present: allowance,
    followup: nextFollowup,
  };

  const system = engineSystemPrompt(req.settings);

  // --- ask the model, repairing a bad shape once
  const ask = async (extra?: string): Promise<{ out: ModelOutput | null; why: string }> => {
    calls += 1;
    const user = engineTurnPrompt(req, problem, rubric, { ...decisions, extra });
    let raw: unknown;
    try {
      raw = await opts.provider.structured({
        system,
        messages: [{ role: "user", content: user }],
        tool: MODEL_OUTPUT_TOOL as never,
        maxTokens: opts.maxOutputTokens,
        model: opts.model,
        temperature: opts.temperature,
      });
    } catch (err) {
      // An unusable answer can be repaired. A dead or refusing service cannot.
      if (err instanceof AiError && err.code === "bad_output") return { out: null, why: err.message };
      throw err;
    }
    const parsed = modelOutputSchema.safeParse(raw);
    return parsed.success ? { out: parsed.data, why: "" } : { out: null, why: zodSummary(parsed.error) };
  };

  let first = await ask();
  if (!first.out) {
    guards.push("repaired-invalid-output");
    first = await ask(`Your previous output was not valid (${first.why}). Call the tool again with valid output that follows the schema exactly.`);
  }

  // --- a model that cannot produce the structure still gets to speak, in plain text, and is checked the same way
  let out: ModelOutput;
  let degraded = false;
  if (first.out) out = first.out;
  else {
    degraded = true;
    guards.push("degraded-to-text");
    calls += 1;
    const text = await opts.provider.text({
      system,
      messages: [{ role: "user", content: engineTurnPrompt(req, problem, rubric, { ...decisions, extra: "Reply with ONLY what you say out loud, as plain sentences. No JSON, no labels." }) }],
      maxTokens: 300,
      model: opts.model,
      temperature: opts.temperature,
    });
    out = { message: text, phase: pre.phase, nextAction: "wait_for_candidate", observations: [], summary: req.engine.summary, present: null };
  }

  const evaluate = (o: ModelOutput): Evaluation => {
    let message = collapseRepeat(sanitizeReply(o.message));
    if (!message) message = neutralProbe(pre.phase);
    return {
      message,
      claims: checkClaims(message, req.facts as Facts, req.workspace !== null),
      leaks: leakedTerms(message, rubric, req, hint),
    };
  };

  let ev = evaluate(out);
  if ((ev.claims.length > 0 || ev.leaks.length > 0) && !degraded) {
    const problems: string[] = [];
    if (ev.claims.length) problems.push(`You stated results the facts do not support: ${ev.claims.map((c) => `"${c.sentence}"`).join(" ")} Only say what FACTS says. If FACTS says nothing, say you have not seen a result.`);
    if (ev.leaks.length) problems.push(`You said ${ev.leaks.map((t) => `"${t}"`).join(", ")} before the candidate did, which gives the approach away in a realistic interview. Ask a question instead.`);
    guards.push(ev.claims.length ? "repaired-unsupported-claim" : "repaired-spoiler");
    const retry = await ask(`Rewrite your reply. ${problems.join(" ")}`);
    if (retry.out) {
      out = retry.out;
      ev = evaluate(out);
    }
  }
  // Still wrong after a repair: do not let it through. Cut the claim, or say something neutral.
  let message = ev.message;
  if (ev.claims.length) {
    guards.push("removed-unsupported-claim");
    message = sanitizeClaims(message, ev.claims);
  }
  if (ev.leaks.length) {
    guards.push("replaced-spoiler");
    message = neutralProbe(pre.phase);
  }

  // --- the rules, not the model, decide the phase and the hint
  const turnStart = req.event.type === "session_start" ? ("introduction" as InterviewPhase) : undefined;
  const reconciled = turnStart ? { phase: turnStart, reason: "stay (opening turn)" } : reconcilePhase(pre.phase, out.phase, turnCtx);
  const finalPhase = reconciled.phase;
  if (out.phase !== finalPhase && !reconciled.reason.startsWith("time")) guards.push(`phase-held:${reconciled.reason}`);

  // Whatever the model put on the shared panel is checked twice: that it is a well-formed action naming something
  // in the registry, and that the rules allow it right now (mode, phase, problem). If not, it is dropped.
  let present: PresentAction | null = null;
  const shown = parsePresent(out.present);
  if (shown.ok) {
    const allowed = checkPresent(shown.action, allowance);
    if (allowed.ok) {
      present = shown.action;
      for (const n of shown.notes) guards.push(n);
    } else guards.push(`removed-present:${allowed.reason}`);
  } else if (shown.reason !== "none") guards.push(`removed-present:${shown.reason}`);

  const shared = req.workspace !== null;
  const observations = out.observations.slice(0, 4).map((o) => ({
    ...o,
    note: o.note.slice(0, 220),
    // Without a shared workspace they cannot have *seen* anything about the code. Only what was said is observed.
    evidence: !shared && ["correctness", "code_quality", "testing", "debugging"].includes(o.criterion) ? ("inferred" as const) : o.evidence,
  }));

  const summary = (out.summary || req.engine.summary).slice(0, MAX_SUMMARY_CHARS);
  const followupConsumed = finalPhase === "followups" && out.nextAction === "ask_followup" && nextFollowup !== null;
  const moved = finalPhase !== req.engine.phase;

  return {
    message,
    phase: finalPhase,
    proposedPhase: out.phase,
    transition: moved
      ? {
          from: req.engine.phase,
          to: finalPhase,
          // If the rules had already moved the interview before the model spoke, that is the reason, not "stay".
          reason: pre.phase !== req.engine.phase && finalPhase === pre.phase ? pre.reason : reconciled.reason === "accepted" ? "interviewer" : reconciled.reason,
        }
      : null,
    nextAction: out.nextAction,
    present,
    observations,
    summary,
    hintLevel: hint?.allowed && hint.level ? hint.level : 0,
    hintDenied: !!hint && !hint.allowed,
    degraded,
    guards,
    followupConsumed,
    calls,
  };
}

export { timePolicy };
