"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PixelButton } from "@/components/pixel/PixelButton";
import { getProblem } from "@/lib/live/problems";
import { difficultyForSeniority, pickProblemFor } from "@/lib/live/job";
import { clearSession, endsAt, isResumable, loadSession, newSession, saveSession } from "@/lib/live/storage";
import {
  DEFAULT_SETTINGS,
  DIFFICULTIES,
  DURATIONS,
  INTERVIEW_MODES,
  INTERVIEW_TYPES,
  JOB_LEVELS,
  LANGUAGES,
  MODE_INFO,
  TYPE_INFO,
  type JobContext,
  type LiveSession,
  type LiveSettings,
} from "@/lib/live/types";
import { useMediaDevices } from "@/lib/live/useMediaDevices";
import { DevicePreview } from "./DevicePreview";
import { JobStep } from "./JobStep";

const LEVEL_LABEL: Record<(typeof JOB_LEVELS)[number], string> = {
  none: "No target level",
  intern: "Intern",
  junior: "Junior",
  mid: "Mid-level",
  senior: "Senior",
};

/** A radio choice drawn as a card. The real input stays in the page for keyboards and screen readers. */
function Choice({
  name,
  value,
  checked,
  onChange,
  disabled,
  children,
  hint,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label
      className={`relative flex min-h-11 cursor-pointer flex-col justify-center border-[3px] px-3 py-2 ${
        disabled ? "cursor-not-allowed border-dashed border-line opacity-60" : checked ? "border-amber bg-ink-3" : "border-line bg-ink hover:border-mute"
      } has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-amber`}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} disabled={disabled} className="sr-only" />
      <span className="text-sm font-bold">{children}</span>
      {hint && <span className="text-xs leading-snug text-mute">{hint}</span>}
    </label>
  );
}

function Group({ legend, children, cols = "sm:grid-cols-2" }: { legend: string; children: ReactNode; cols?: string }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-display text-sm font-bold uppercase tracking-widest text-amber">{legend}</legend>
      <div className={`grid grid-cols-1 gap-2 ${cols}`}>{children}</div>
    </fieldset>
  );
}

export function Lobby() {
  const router = useRouter();
  const [settings, setSettings] = useState<LiveSettings>(DEFAULT_SETTINGS);
  const [resume, setResume] = useState<{ session: LiveSession; minutesLeft: number } | null>(null);
  const media = useMediaDevices();

  useEffect(() => {
    const saved = loadSession();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage once on mount
    if (isResumable(saved)) setResume({ session: saved, minutesLeft: Math.max(0, Math.round((endsAt(saved) - Date.now()) / 60000)) });
  }, []);

  const set = <K extends keyof LiveSettings>(key: K, value: LiveSettings[K]) => setSettings((s) => ({ ...s, [key]: value }));

  // Adding a job picks "best match" and a difficulty that suits the role's seniority; the person can change both.
  const setJob = (job: JobContext | null) =>
    setSettings((s) => ({
      ...s,
      job,
      type: job ? "match" : s.type === "match" ? "algorithms" : s.type,
      difficulty: job ? difficultyForSeniority(job.seniority) : s.difficulty,
    }));
  const choice = pickProblemFor(settings.job, settings.type, settings.difficulty);

  const join = () => {
    // Joining starts with camera and microphone OFF, whatever the preview did.
    media.stopAll();
    const saved = saveSession(newSession(settings, choice.problem));
    if (!saved) {
      // Storage is blocked: the interview still works, it just cannot survive a reload.
      console.warn("Codrill Live: browser storage is unavailable, so this interview cannot be recovered after a reload.");
    }
    router.push("/live/room");
  };

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="pixel-heading text-[clamp(1.875rem,4vw,2.75rem)]">Live interview</h1>
        <p className="mt-2 max-w-2xl text-mute">
          Codrill Live is a practice remote interview. Talk with an AI interviewer, write Python together in a shared editor, run tests, and get feedback. It is a separate mode from the
          game: nothing here changes your level, XP or coins.
        </p>
      </header>

      {resume && (
        <section aria-label="Unfinished interview" className="pixel-panel flex flex-wrap items-center justify-between gap-4 p-4">
          <div>
            <p className="font-display text-sm font-bold uppercase tracking-widest text-amber">Interview in progress</p>
            <p className="text-sm">
              {getProblem(resume.session.problemId)?.title ?? "Your interview"} · about {resume.minutesLeft} min left
            </p>
          </div>
          <div className="flex gap-3">
            <PixelButton onClick={() => router.push("/live/room")}>Resume</PixelButton>
            <PixelButton
              variant="ghost"
              onClick={() => {
                clearSession();
                setResume(null);
              }}
            >
              Discard
            </PixelButton>
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            join();
          }}
          className="pixel-panel flex flex-col gap-6 p-5 sm:p-6"
          aria-label="Interview setup"
        >
          <Group legend="Mode">
            {INTERVIEW_MODES.map((m) => (
              <Choice key={m} name="mode" value={m} checked={settings.mode === m} onChange={() => set("mode", m)} hint={MODE_INFO[m].blurb}>
                {MODE_INFO[m].label}
              </Choice>
            ))}
          </Group>

          <Group legend="Interview type" cols="sm:grid-cols-3">
            {settings.job && (
              <Choice name="type" value="match" checked={settings.type === "match"} onChange={() => set("type", "match")} hint="Picks the problem that fits the job posting best">
                Best match for the job
              </Choice>
            )}
            {INTERVIEW_TYPES.map((t) => (
              <Choice key={t} name="type" value={t} checked={settings.type === t} onChange={() => set("type", t)} hint={TYPE_INFO[t].blurb}>
                {TYPE_INFO[t].label}
              </Choice>
            ))}
          </Group>

          {settings.job && (
            <p className="-mt-3 text-sm text-mute" role="status">
              Your problem: <b className="text-paper">{choice.problem.title}</b>
              {choice.matched.length > 0 ? ` (chosen because the posting mentions ${choice.matched.slice(0, 3).join(", ")})` : ""}.
            </p>
          )}

          <Group legend="Language" cols="sm:grid-cols-3">
            {LANGUAGES.map((l) => (
              <Choice
                key={l.id}
                name="language"
                value={l.id}
                checked={settings.language === l.id}
                onChange={() => set("language", l.id)}
                disabled={!l.runnable}
                hint={l.runnable ? "Runs in your browser" : "Can't run code yet"}
              >
                {l.label}
              </Choice>
            ))}
          </Group>

          <Group legend="Difficulty" cols="grid-cols-3">
            {DIFFICULTIES.map((d) => (
              <Choice key={d} name="difficulty" value={d} checked={settings.difficulty === d} onChange={() => set("difficulty", d)}>
                <span className="capitalize">{d}</span>
              </Choice>
            ))}
          </Group>

          <Group legend="Length" cols="grid-cols-3">
            {DURATIONS.map((d) => (
              <Choice key={d} name="duration" value={String(d)} checked={settings.durationMinutes === d} onChange={() => set("durationMinutes", d)}>
                {d} minutes
              </Choice>
            ))}
          </Group>

          <div className="flex flex-col gap-2">
            <label htmlFor="live-level" className="font-display text-sm font-bold uppercase tracking-widest text-amber">
              Target job level <span className="font-sans text-xs font-normal normal-case tracking-normal text-mute">(optional)</span>
            </label>
            <select
              id="live-level"
              value={settings.jobLevel}
              onChange={(e) => set("jobLevel", e.target.value as LiveSettings["jobLevel"])}
              className="min-h-11 max-w-xs border-[3px] border-line bg-ink px-3 text-base text-paper focus:border-amber focus:outline-none"
            >
              {JOB_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {LEVEL_LABEL[l]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t-[3px] border-line pt-4">
            <PixelButton type="submit" size="lg">
              Join interview
            </PixelButton>
            <p className="max-w-sm text-sm text-mute">You join with your microphone and camera off. Starting counts as one of today&apos;s runs.</p>
          </div>
        </form>

        <div className="flex flex-col gap-6">
          <JobStep job={settings.job ?? null} onChange={setJob} />
          <DevicePreview media={media} />
        </div>
      </div>
    </div>
  );
}
