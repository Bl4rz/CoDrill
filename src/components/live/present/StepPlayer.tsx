"use client";

import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Step } from "@/lib/live/present/steps";

const STEP_MS = 1800;

const btn = "min-h-11 border-[3px] border-line px-3 font-medium hover:border-amber disabled:cursor-not-allowed disabled:opacity-40";

/**
 * Steps through a recorded demonstration: back, play or pause, next, reset, a scrubber, and the explanation for the
 * current step in a live region. Nothing moves until the learner presses Play, so it also suits anyone who prefers
 * reduced motion. The picture is drawn by `render` from the step's data.
 */
export function StepPlayer<V>({ steps, render, label, footer }: { steps: Step<V>[]; render: (view: V, step: Step<V>) => ReactNode; label: string; footer?: ReactNode }) {
  const [i, setI] = useState(0);
  const [playRequested, setPlayRequested] = useState(false);
  const last = steps.length - 1;
  const playing = playRequested && i < last;

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setI((k) => Math.min(last, k + 1)), STEP_MS);
    return () => clearInterval(t);
  }, [playing, last]);

  const step = steps[Math.min(i, last)];
  const go = (k: number) => {
    setPlayRequested(false);
    setI(Math.max(0, Math.min(last, k)));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
    if (e.key === "ArrowRight") go(i + 1);
    else if (e.key === "ArrowLeft") go(i - 1);
    else return;
    e.preventDefault();
  };

  return (
    <div className="flex flex-col gap-3" role="group" aria-label={label} onKeyDown={onKey} tabIndex={0}>
      <div className="border-[3px] border-line bg-ink p-2">{render(step.view, step)}</div>

      <div className="min-h-[5.5rem] border-[3px] border-line bg-ink-2 px-3 py-2" role="status" aria-live="polite">
        <p className="text-xs font-bold uppercase tracking-widest text-amber">
          Step {i + 1} of {steps.length} · {step.title}
        </p>
        <p className="mt-1 text-[0.9375rem] leading-snug">{step.explain}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous step">
          Back
        </button>
        {playing ? (
          <button type="button" className="min-h-11 border-[3px] border-amber bg-amber px-4 font-bold text-ink hover:bg-amber-l" onClick={() => setPlayRequested(false)}>
            Pause
          </button>
        ) : (
          <button
            type="button"
            className="min-h-11 border-[3px] border-amber bg-amber px-4 font-bold text-ink hover:bg-amber-l"
            onClick={() => {
              if (i >= last) setI(0);
              setPlayRequested(true);
            }}
          >
            {i >= last ? "Play again" : i === 0 ? "Play" : "Play on"}
          </button>
        )}
        <button type="button" className={btn} onClick={() => go(i + 1)} disabled={i >= last} aria-label="Next step">
          Next
        </button>
        <button type="button" className={btn} onClick={() => go(0)} disabled={i === 0 && !playing}>
          Reset
        </button>
        <input
          type="range"
          min={0}
          max={last}
          value={Math.min(i, last)}
          onChange={(e) => go(Number(e.target.value))}
          className="min-w-24 flex-1 accent-amber"
          aria-label={`Step, from 1 to ${steps.length}`}
        />
      </div>
      {footer}
    </div>
  );
}
