import { NextRequest, NextResponse } from "next/server";
import { liveAi } from "@/lib/ai/config";
import { AiError, publicMessage } from "@/lib/ai/types";
import { guardAi, guardNewSession, refundNewSession } from "@/lib/usage";
import { getProblem } from "@/lib/live/problems";
import { engineTurnSchema } from "@/lib/live/engine/schema";
import { rubricFor } from "@/lib/live/engine/rubrics";
import { respondToTurn } from "@/lib/live/engine/respond";

/**
 * One turn of the Codrill Live interview engine. The browser owns the state and sends a compact slice of it
 * with a meaningful event (a finished answer, a test run, a request for help, a phase change, the clock), never
 * a keystroke. The server stays stateless: it validates, asks the configured model, checks what comes back
 * against the facts and the interview rules, and returns the message, the phase and the assessment notes.
 *
 * Limits: starting an interview counts as one daily run, every turn counts against the site-wide AI cap, each
 * interview is capped at LIVE_MAX_TURNS turns, and the route has a per-IP rate limit (src/proxy.ts).
 * Keys live in server environment variables only and are never returned.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "That request was not valid." }, { status: 400 });
  }
  const parsed = engineTurnSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "That request was not valid." }, { status: 400 });
  const turn = parsed.data;

  const problem = getProblem(turn.problemId);
  const rubric = rubricFor(turn.problemId);
  if (!problem || !rubric) return NextResponse.json({ error: "That problem does not exist." }, { status: 404 });

  let ai;
  try {
    ai = liveAi();
  } catch (err) {
    console.error("Live AI is misconfigured:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: publicMessage(err) }, { status: 500 });
  }

  if (turn.engine.turns >= ai.config.maxTurns) {
    return NextResponse.json({ error: "This interview has used all of its turns. End it to see your feedback.", reason: "turn_limit" }, { status: 429 });
  }

  let userId: string | null = null;
  if (turn.event.type === "session_start") {
    const guard = await guardNewSession(req);
    if (guard.response) return guard.response;
    userId = guard.userId;
  } else {
    const blocked = await guardAi();
    if (blocked) return blocked;
  }

  try {
    const result = await respondToTurn(turn, problem, rubric, {
      provider: ai.provider,
      model: ai.config.model,
      maxOutputTokens: ai.config.maxOutputTokens,
      temperature: ai.config.temperature,
    });
    return NextResponse.json({
      message: result.message,
      phase: result.phase,
      transition: result.transition,
      nextAction: result.nextAction,
      visualId: result.visualId,
      observations: result.observations,
      summary: result.summary,
      hintLevel: result.hintLevel,
      hintDenied: result.hintDenied,
      followupConsumed: result.followupConsumed,
      degraded: result.degraded,
    });
  } catch (err) {
    // Log the kind of failure, never the candidate's words or a provider's raw message.
    console.error("Live turn failed:", err instanceof AiError ? err.code : "unexpected");
    if (userId) await refundNewSession(userId);
    const status = err instanceof AiError ? (err.code === "rate_limit" ? 503 : err.code === "timeout" ? 504 : err.code === "auth" || err.code === "config" ? 500 : 502) : 502;
    return NextResponse.json({ error: publicMessage(err) }, { status });
  }
}
