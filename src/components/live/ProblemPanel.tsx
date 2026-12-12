import type { ReactNode } from "react";
import type { LiveProblem } from "@/lib/live/types";
import { DifficultyBadge } from "@/components/DifficultyBadge";

/** `code` in a sentence becomes monospace. Plain text otherwise: the statement is trusted, but rendered as text. */
function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`)/g).map((part, i) =>
    part.startsWith("`") && part.endsWith("`") && part.length > 2 ? (
      <code key={i} className="bg-ink px-1 font-mono text-[0.9em] text-green">
        {part.slice(1, -1)}
      </code>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

export function ProblemPanel({ problem, hintsUsed, tailoredFor }: { problem: LiveProblem; hintsUsed: number; tailoredFor?: { roleTitle: string; matched: string[] } | null }) {
  return (
    <section aria-label="Problem" className="flex h-full min-h-0 flex-col overflow-y-auto bg-ink-2 p-4 text-[0.9375rem] leading-relaxed">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-xl font-bold leading-tight">{problem.title}</h2>
        <DifficultyBadge difficulty={problem.difficulty} />
      </div>
      <p className="mt-1 text-xs uppercase tracking-widest text-mute">{problem.topics.join(" · ")}</p>
      {tailoredFor && (
        <p className="mt-2 border-l-[3px] border-green bg-ink px-2 py-1 text-xs text-mute">
          <b className="text-green">Tailored for {tailoredFor.roleTitle}.</b>{" "}
          {tailoredFor.matched.length > 0 ? `Chosen because the posting mentions ${tailoredFor.matched.slice(0, 3).join(", ")}.` : "The interviewer will also ask role-specific questions."}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3">
        {problem.statement.split("\n\n").map((para, i) => (
          <p key={i}>{inline(para)}</p>
        ))}
      </div>

      <h3 className="mt-5 font-display text-sm font-bold uppercase tracking-widest text-amber">Examples</h3>
      <div className="mt-2 flex flex-col gap-3">
        {problem.examples.map((ex, i) => (
          <div key={i} className="border-l-[3px] border-line bg-ink px-3 py-2 font-mono text-[0.8125rem]">
            <p>
              <span className="text-mute">Input: </span>
              {ex.input}
            </p>
            <p>
              <span className="text-mute">Output: </span>
              {ex.output}
            </p>
            {ex.explanation && <p className="mt-1 font-sans text-mute">{ex.explanation}</p>}
          </div>
        ))}
      </div>

      <h3 className="mt-5 font-display text-sm font-bold uppercase tracking-widest text-amber">Constraints</h3>
      <ul className="mt-2 list-disc pl-5 text-mute">
        {problem.constraints.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>

      <p className="mt-5 border-t-[3px] border-line pt-3 text-xs text-mute">
        Write <code className="font-mono text-green">{problem.functionName}</code>. Hints used: {hintsUsed} of {problem.hints.length}.
      </p>
    </section>
  );
}
