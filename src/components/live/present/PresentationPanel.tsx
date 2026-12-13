"use client";

import { describePresent, resolveVisual, type PresentAction } from "@/lib/live/present/actions";
import { CODE_EXAMPLES, getCodeExample } from "@/lib/live/present/codeExamples";
import { availableResources, getAvailableResource, TOPIC_LABEL, type Difficulty, type TopicId } from "@/lib/live/present/resources";
import { PLANNED_VISUAL_TOPICS, VISUALS, VISUAL_IDS } from "@/lib/live/engine/visuals";
import { LegacyVisual } from "../Visuals";
import { CodeExampleView } from "./CodeExampleView";
import { ImageCard } from "./ImageCard";
import { StepVisual } from "./StepVisual";
import { VideoCard } from "./VideoCard";

const chip = "inline-block border-2 border-line px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-widest text-mute";

interface Meta {
  title: string;
  topic: TopicId;
  difficulty: Difficulty;
  what: string;
}

export function metaFor(a: PresentAction): Meta | null {
  switch (a.kind) {
    case "visual":
      return { title: VISUALS[a.id].title, topic: VISUALS[a.id].topic, difficulty: VISUALS[a.id].difficulty, what: "Demonstration" };
    case "code_example": {
      const e = getCodeExample(a.id);
      return e ? { title: e.title, topic: e.topic, difficulty: e.difficulty, what: "Annotated code" } : null;
    }
    case "video":
    case "image": {
      const r = getAvailableResource(a.id, a.kind);
      return r ? { title: r.title, topic: r.topic, difficulty: r.difficulty, what: a.kind === "video" ? "Video" : "Illustration" } : null;
    }
    default:
      return null;
  }
}

/** Just the item, with no frame. Used in the room's Learn tab and in the dialog on the summary. */
export function PresentationViewer({ action, active = true }: { action: PresentAction; active?: boolean }) {
  switch (action.kind) {
    case "visual": {
      const { visual } = resolveVisual(action.id, action.params);
      return visual.kind === "stepper" ? <StepVisual key={JSON.stringify(visual.params)} visual={visual} /> : <LegacyVisual id={action.id} />;
    }
    case "video": {
      const v = getAvailableResource(action.id, "video");
      return v && v.kind === "video" ? <VideoCard video={v} active={active} /> : null;
    }
    case "image": {
      const r = getAvailableResource(action.id, "image");
      return r && r.kind === "image" ? <ImageCard image={r} /> : null;
    }
    case "code_example": {
      const e = getCodeExample(action.id);
      return e ? <CodeExampleView key={e.id} example={e} /> : null;
    }
    default:
      return null;
  }
}

/**
 * The shared presentation panel. It is its own place: it never touches the candidate's code or whiteboard, which stay
 * exactly as they were in their own tabs. It is not the candidate's screen, and nothing here is sent anywhere.
 */
export function PresentationPanel({
  action,
  from,
  onChange,
  onBack,
  backLabel,
  active,
  problemId,
}: {
  action: PresentAction | null;
  /** Who put the current item here */
  from: "interviewer" | "you";
  onChange: (a: PresentAction | null) => void;
  onBack: () => void;
  backLabel: string;
  active: boolean;
  problemId: string;
}) {
  const meta = action ? metaFor(action) : null;
  const shown = action && meta ? action : null;
  return (
    <section aria-label="Learn" className="flex h-full min-h-0 flex-col bg-ink-2">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-[3px] border-line px-3 py-2">
        <p className="text-xs font-bold uppercase tracking-widest text-mute">
          {shown ? (from === "interviewer" ? "The interviewer is showing this" : "You opened this") : "Learning library"} <span className="font-normal normal-case tracking-normal opacity-80">· separate from your code</span>
        </p>
        <div className="flex gap-2">
          {shown && (
            <button type="button" onClick={() => onChange(null)} className="min-h-10 border-[3px] border-line px-3 text-sm font-medium hover:border-amber">
              Library
            </button>
          )}
          <button type="button" onClick={onBack} className="min-h-10 border-[3px] border-amber bg-amber px-3 text-sm font-bold text-ink hover:bg-amber-l">
            {backLabel}
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {shown && meta ? (
          <div className="mx-auto flex max-w-3xl flex-col gap-3">
            <div>
              <h2 className="pixel-heading text-lg">{meta.title}</h2>
              <p className="mt-1 flex flex-wrap gap-1.5">
                <span className={chip}>{meta.what}</span>
                <span className={chip}>{TOPIC_LABEL[meta.topic]}</span>
                <span className={chip}>{meta.difficulty}</span>
              </p>
            </div>
            <PresentationViewer action={shown} active={active} />
          </div>
        ) : (
          <Library onOpen={onChange} problemId={problemId} />
        )}
      </div>
    </section>
  );
}

function Library({ onOpen, problemId }: { onOpen: (a: PresentAction) => void; problemId: string }) {
  const item = "flex min-h-11 w-full flex-col items-start gap-0.5 border-[3px] border-line bg-ink px-3 py-2 text-left hover:border-amber";
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <p className="text-sm text-mute">Pick anything to look at. The interviewer may also show you something here when it helps. Your code is not touched.</p>

      <Group title="Step-by-step demonstrations">
        {VISUAL_IDS.map((id) => (
          <button key={id} type="button" className={item} onClick={() => onOpen({ kind: "visual", id })}>
            <span className="font-medium">{VISUALS[id].title}</span>
            <span className="text-sm text-mute">{VISUALS[id].blurb}</span>
          </button>
        ))}
      </Group>

      <Group title="Annotated code">
        {CODE_EXAMPLES.map((e) => {
          const hidden = e.solves.includes(problemId);
          return hidden ? (
            <div key={e.id} className="flex min-h-11 flex-col gap-0.5 border-[3px] border-dashed border-line px-3 py-2 opacity-80">
              <span className="font-medium">{e.title}</span>
              <span className="text-sm text-mute">Hidden until the interview is over: it is the answer to today&apos;s problem.</span>
            </div>
          ) : (
            <button key={e.id} type="button" className={item} onClick={() => onOpen({ kind: "code_example", id: e.id })}>
              <span className="font-medium">{e.title}</span>
              <span className="text-sm text-mute">{e.description}</span>
            </button>
          );
        })}
      </Group>

      <Group title="Illustrations">
        {availableResources("image").map((r) => (
          <button key={r.id} type="button" className={item} onClick={() => onOpen({ kind: "image", id: r.id })}>
            <span className="font-medium">{r.title}</span>
            <span className="text-sm text-mute">{r.description}</span>
          </button>
        ))}
      </Group>

      <Group title="Videos from other creators">
        {availableResources("video").map((r) => (
          <button key={r.id} type="button" className={item} onClick={() => onOpen({ kind: "video", id: r.id })}>
            <span className="font-medium">{r.title}</span>
            <span className="text-sm text-mute">
              {r.attribution.author} · {r.difficulty}. {r.description}
            </span>
          </button>
        ))}
      </Group>

      <div>
        <h3 className="mb-1 text-xs font-bold uppercase tracking-widest text-mute">Not built yet</h3>
        <p className="text-sm text-mute">{PLANNED_VISUAL_TOPICS.map((p) => TOPIC_LABEL[p.topic]).join(", ")}. The interviewer cannot show these, and will not say it can.</p>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-amber">{title}</h3>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

export { describePresent };
