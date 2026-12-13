"use client";

import { useState } from "react";
import { describePresent, type PresentAction } from "@/lib/live/present/actions";
import { studyListForProblem } from "@/lib/live/present/policy";
import { VISUALS } from "@/lib/live/engine/visuals";
import { metaFor, PresentationViewer } from "./present/PresentationPanel";
import type { LiveProblem } from "@/lib/live/types";

/**
 * After the interview: the explanations and videos that Realistic mode keeps out of the way while you are being
 * interviewed. Everything here comes from the same approved library the interviewer uses.
 */
export function StudySection({ problem, realistic }: { problem: LiveProblem; realistic: boolean }) {
  const [open, setOpen] = useState<PresentAction | null>(null);
  const list = studyListForProblem(problem.topics, problem.id);
  const items: { action: PresentAction; sub: string }[] = [
    ...list.visuals.map((id) => ({ action: { kind: "visual", id } as PresentAction, sub: VISUALS[id].blurb })),
    ...list.examples.map((e) => ({ action: { kind: "code_example", id: e.id } as PresentAction, sub: e.description })),
    ...list.videos.map((v) => ({ action: { kind: "video", id: v.id } as PresentAction, sub: `Video by ${v.attribution.author}` })),
  ];
  if (items.length === 0) return null;
  const meta = open ? metaFor(open) : null;
  return (
    <section aria-label="Keep learning" className="pixel-panel flex flex-col gap-3 p-5">
      <h2 className="pixel-heading text-xl">Keep learning</h2>
      <p className="text-sm text-mute">
        {realistic ? "These were kept out of the interview so it stayed realistic. " : ""}Picked for the ideas in {problem.title}. Each one opens here, and nothing is sent anywhere until you press Play on a video.
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map(({ action, sub }) => (
          <li key={`${action.kind}-${"id" in action ? action.id : ""}`}>
            <button type="button" onClick={() => setOpen(action)} className="flex min-h-11 w-full flex-col items-start gap-0.5 border-[3px] border-line bg-ink px-3 py-2 text-left hover:border-amber">
              <span className="font-medium">{describePresent(action)}</span>
              <span className="text-sm text-mute">{sub}</span>
            </button>
          </li>
        ))}
      </ul>
      {open && meta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/90 p-4" role="dialog" aria-modal="true" aria-labelledby="study-title">
          <div className="pixel-panel flex max-h-[90dvh] w-full max-w-2xl flex-col gap-3 overflow-y-auto p-5">
            <div className="flex items-start justify-between gap-3">
              <h3 id="study-title" className="pixel-heading text-lg">
                {meta.title}
              </h3>
              <button type="button" onClick={() => setOpen(null)} autoFocus className="min-h-11 shrink-0 border-[3px] border-line px-3 font-medium hover:border-amber">
                Close
              </button>
            </div>
            <PresentationViewer action={open} />
          </div>
        </div>
      )}
    </section>
  );
}
