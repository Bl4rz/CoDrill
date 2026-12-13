"use client";

import Link from "next/link";
import { Chunks } from "@/components/pixel/Chunks";
import { PixelButton, PixelLink } from "@/components/pixel/PixelButton";
import { scoreTone } from "@/lib/grade";
import { MODE_INFO, TYPE_INFO, type LiveProblem, type LiveSession } from "@/lib/live/types";
import { CRITERION_LABEL, latestByCriterion } from "@/lib/live/engine/state";
import { PHASES, PHASE_INFO } from "@/lib/live/engine/phases";
import type { FeedbackState } from "@/lib/live/useLiveInterview";
import { StudySection } from "./StudySection";

function transcriptText(session: LiveSession, problem: LiveProblem): string {
  const lines = [
    `Codrill Live: ${problem.title} (${MODE_INFO[session.settings.mode].label})`,
    `Started ${new Date(session.startedAt).toLocaleString()}`,
    "",
    ...session.messages.map((m) => `${m.speaker === "interviewer" ? "Interviewer" : m.speaker === "candidate" ? "You" : "Note"}: ${m.text}`),
    "",
    "Final code:",
    session.code,
  ];
  return lines.join("\n");
}

function download(session: LiveSession, problem: LiveProblem) {
  const url = URL.createObjectURL(new Blob([transcriptText(session, problem)], { type: "text/plain" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `codrill-live-${problem.id}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

const mmss = (ms: number) => `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`;

export function Summary({
  session,
  problem,
  feedback,
  onRetryFeedback,
  onNew,
}: {
  session: LiveSession;
  problem: LiveProblem;
  feedback: FeedbackState;
  onRetryFeedback: () => void;
  onNew: () => void;
}) {
  const lastTests = [...session.runs].reverse().find((r) => r.kind === "tests");
  const passed = lastTests?.passed ?? 0;
  const total = problem.tests.length;
  const used = (session.endedAt ?? session.startedAt) - session.startedAt;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-6 px-4 py-8">
      <header>
        <p className="text-xs uppercase tracking-widest text-mute">Interview finished · {MODE_INFO[session.settings.mode].label}</p>
        <h1 className="mt-1 font-display text-3xl font-bold">{problem.title}</h1>
        <p className="text-mute">
          {TYPE_INFO[problem.type].label} · {session.settings.difficulty} · {session.settings.language}{session.settings.job ? ` · for ${session.settings.job.roleTitle}` : ""}
        </p>
      </header>

      <section aria-label="Results" className="pixel-panel flex flex-col gap-4 p-5">
        <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <p>
            <b className="text-amber">Time used</b> {mmss(used)} of {session.settings.durationMinutes} min
          </p>
          <p>
            <b className="text-amber">Test runs</b> {session.runs.length}
          </p>
          <p>
            <b className="text-amber">Hint level reached</b> {session.engine?.hintLevel ?? session.hintsUsed.length} of 3
          </p>
        </div>
        <div>
          <p className="mb-1.5 font-display text-sm font-bold uppercase tracking-widest">
            Tests passing on your last run: {lastTests ? `${passed} of ${total}` : "you never ran the tests"}
          </p>
          <Chunks value={lastTests ? Math.round((passed / Math.max(1, total)) * 10) : 0} tone={scoreTone(lastTests ? (passed / total) * 100 : 0)} label={`${passed} of ${total} tests passed`} />
        </div>
      </section>

      {session.engine && (
        <section aria-label="How the interview went" className="pixel-panel flex flex-col gap-4 p-5">
          <div>
            <h2 className="pixel-heading text-xl">How it went</h2>
            <p className="mt-1 text-sm text-mute">The interviewer made these notes as you went. &quot;Seen&quot; means it saw or heard it directly; &quot;read&quot; means it is a judgement about your thinking.</p>
          </div>
          <ol className="flex flex-wrap gap-1.5" aria-label="Phases you went through">
            {PHASES.map((p) => {
              const reached = session.engine!.history.some((h) => h.phase === p);
              return (
                <li key={p} className={`border-2 px-2 py-0.5 text-xs ${reached ? "border-green-d text-green" : "border-line text-mute"}`}>
                  {PHASE_INFO[p].label}
                </li>
              );
            })}
          </ol>
          {Object.keys(latestByCriterion(session.engine.observations)).length > 0 ? (
            <ul className="flex flex-col gap-2">
              {Object.entries(latestByCriterion(session.engine.observations)).map(([criterion, o]) => (
                <li key={criterion} className={`border-l-[3px] bg-ink px-3 py-2 text-sm ${o!.rating === "strong" ? "border-green" : o!.rating === "weak" ? "border-red" : "border-amber"}`}>
                  <p className="flex flex-wrap items-baseline gap-2">
                    <b>{CRITERION_LABEL[criterion as keyof typeof CRITERION_LABEL]}</b>
                    <span className="text-xs uppercase tracking-widest text-mute">
                      {o!.rating} · {o!.evidence === "observed" ? "seen" : "read"}
                    </span>
                  </p>
                  <p className="text-mute">{o!.note}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-mute">The interviewer did not record any notes in this interview.</p>
          )}
        </section>
      )}

      <section aria-label="Feedback" className="pixel-panel flex flex-col gap-4 p-5" aria-live="polite">
        <h2 className="pixel-heading text-xl">Feedback</h2>
        {feedback.status === "loading" && <p className="text-mute">Writing your feedback...</p>}
        {feedback.status === "error" && (
          <div role="alert" className="flex flex-col items-start gap-2">
            <p className="text-red">{feedback.message}</p>
            <PixelButton size="sm" onClick={onRetryFeedback}>
              Try again
            </PixelButton>
          </div>
        )}
        {feedback.status === "ready" && (
          <>
            <p>{feedback.data.summary}</p>
            <div className="flex flex-col gap-3">
              {(
                [
                  ["Problem solving", feedback.data.scores.problemSolving],
                  ["Coding", feedback.data.scores.coding],
                  ["Communication", feedback.data.scores.communication],
                ] as const
              ).map(([label, score]) => (
                <div key={label}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>{label}</span>
                    <span className="font-mono text-mute">{score}/10</span>
                  </div>
                  <Chunks value={score} tone={scoreTone(score * 10)} label={`${label}, ${score} out of 10`} />
                </div>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-widest text-green">Went well</h3>
                <ul className="mt-1 list-disc pl-5 text-sm">{feedback.data.strengths.map((s) => <li key={s}>{s}</li>)}</ul>
              </div>
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-widest text-amber">Work on</h3>
                <ul className="mt-1 list-disc pl-5 text-sm">{feedback.data.improvements.map((s) => <li key={s}>{s}</li>)}</ul>
              </div>
            </div>
            <p className="border-t-[3px] border-line pt-3 text-sm">
              <b className="text-amber">Next step: </b>
              {feedback.data.nextStep}
            </p>
          </>
        )}
      </section>

      <StudySection problem={problem} realistic={session.settings.mode === "realistic"} />

      <div className="flex flex-wrap items-center gap-3">
        <PixelButton onClick={onNew}>New interview</PixelButton>
        <PixelButton variant="ghost" onClick={() => download(session, problem)}>
          Download transcript
        </PixelButton>
        <PixelLink href="/hub" variant="ghost">
          Back to hub
        </PixelLink>
      </div>
      <p className="text-xs text-mute">
        This interview is saved in this browser only. Codrill did not record your voice or camera.{" "}
        <Link href="/live" className="underline underline-offset-4 hover:text-amber">
          Start another
        </Link>
      </p>
    </main>
  );
}
