import { NextRequest, NextResponse } from "next/server";
import { callChat } from "@/lib/ai";
import { guardAi, guardNewSession, refundNewSession } from "@/lib/usage";
import { getProblem } from "@/lib/live/problems";
import { SOLUTIONS } from "@/lib/live/solutions";
import { turnSchema } from "@/lib/live/schemas";
import { buildTurnMessage, interviewerSystemPrompt, nextHintIndex, sanitizeReply } from "@/lib/live/prompt";

/**
 * One turn of the Codrill Live interviewer. Stateless: the browser sends the recent transcript and,
 * only if the candidate shared the workspace, a snapshot of it. The reply is plain text meant to be
 * spoken. Nothing is stored here, and no audio or video ever reaches this route.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "That request was not valid." }, { status: 400 });
  }
  const parsed = turnSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "That request was not valid." }, { status: 400 });
  }
  const turn = parsed.data;
  const problem = getProblem(turn.problemId);
  if (!problem) return NextResponse.json({ error: "That problem does not exist." }, { status: 404 });

  // Starting an interview counts as one run toward the daily limit, like any other; every later
  // turn is only checked against the site-wide AI cap.
  let userId: string | null = null;
  if (turn.event === "start") {
    const guard = await guardNewSession(req);
    if (guard.response) return guard.response;
    userId = guard.userId;
  } else {
    const blocked = await guardAi();
    if (blocked) return blocked;
  }

  try {
    const text = await callChat({
      system: interviewerSystemPrompt(turn.settings, problem, SOLUTIONS[problem.id] ?? ""),
      messages: [{ role: "user", content: buildTurnMessage(turn, problem) }],
      maxTokens: 350,
    });
    const reply = sanitizeReply(text);
    if (!reply) throw new Error("The interviewer did not answer. Try again.");
    return NextResponse.json({
      reply,
      hintIndex: turn.event === "hint" ? nextHintIndex(turn.hintsUsed, problem.hints.length) : null,
    });
  } catch (err) {
    console.error(err);
    if (userId) await refundNewSession(userId);
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
