import { PHASES, PHASE_INFO, phaseIndex, type InterviewPhase } from "@/lib/live/engine/phases";

/**
 * Where the interview is, out of eleven phases. A real interview has a shape, and knowing the shape (what the
 * interviewer expects of you now, and what comes next) is part of practising it.
 */
export function PhaseBar({ phase, compact = false }: { phase: InterviewPhase; compact?: boolean }) {
  const i = phaseIndex(phase);
  return (
    <div className="flex flex-col gap-1.5 border-b-[3px] border-line bg-ink-2 px-3 py-2" role="group" aria-label="Interview progress">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm" role="status" aria-live="polite">
        <b className="font-display uppercase tracking-widest text-amber">
          Phase {i + 1} of {PHASES.length}
        </b>
        <span className="font-medium">{PHASE_INFO[phase].label}</span>
        {!compact && <span className="hidden text-mute md:inline">· {PHASE_INFO[phase].candidateDoes}</span>}
      </p>
      <ol className="flex gap-[3px]" aria-hidden="true">
        {PHASES.map((p, idx) => (
          <li
            key={p}
            title={PHASE_INFO[p].label}
            className={`h-2 flex-1 ${idx < i ? "bg-green-d" : idx === i ? "bg-amber" : "bg-ink-3"}`}
          />
        ))}
      </ol>
    </div>
  );
}
