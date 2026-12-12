"use client";

import { useState } from "react";
import { JobPostingForm } from "@/components/JobPostingForm";
import { RoleSummaryConfirm } from "@/components/RoleSummaryConfirm";
import { PixelButton } from "@/components/pixel/PixelButton";
import { postJson } from "@/lib/api-client";
import type { RoleSummary } from "@/lib/types";
import type { JobContext } from "@/lib/live/types";

/**
 * Optional: tailor the practice interview to a real job. The posting (a link or pasted text) goes through
 * the same analyser as the main game, the person confirms or edits what was found, and Codrill then writes
 * role-specific discussion questions. The posting text itself is not kept: only the confirmed summary is.
 */
export function JobStep({ job, onChange }: { job: JobContext | null; onChange: (job: JobContext | null) => void }) {
  const [step, setStep] = useState<"idle" | "form" | "confirm">("idle");
  const [summary, setSummary] = useState<RoleSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function confirm(s: RoleSummary) {
    setError(null);
    try {
      const data = await postJson<{ questions: string[] }>("/api/live/job-questions", {
        roleTitle: s.role_title,
        seniority: s.seniority,
        techStack: s.tech_stack,
        focusAreas: s.focus_areas,
      });
      onChange({ roleTitle: s.role_title, seniority: s.seniority, techStack: s.tech_stack, focusAreas: s.focus_areas, questions: data.questions });
      setStep("idle");
      setSummary(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't prepare the questions. Try again.");
    }
  }

  return (
    <section aria-label="Tailor to a job" className="pixel-panel flex flex-col gap-4 p-5">
      <div>
        <h2 className="pixel-heading text-lg">Practice for a specific job</h2>
        <p className="mt-1 text-sm text-mute">
          Optional. Add a job posting link or paste the text. Codrill picks the coding problem that fits the role best and the interviewer asks you
          questions about the role itself.
        </p>
      </div>

      {job && step === "idle" && (
        <div className="flex flex-col gap-3">
          <div className="border-l-[3px] border-green bg-ink px-3 py-2 text-sm">
            <p>
              <b className="text-green">Tailored for:</b> {job.roleTitle} <span className="text-mute">({job.seniority})</span>
            </p>
            {job.techStack.length > 0 && <p className="text-mute">Stack: {job.techStack.slice(0, 8).join(", ")}</p>}
            <p className="text-mute">
              {job.questions.length} role-specific question{job.questions.length === 1 ? "" : "s"} ready
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <PixelButton variant="ghost" size="sm" onClick={() => setStep("form")}>
              Use a different job
            </PixelButton>
            <PixelButton variant="ghost" size="sm" onClick={() => onChange(null)}>
              Remove
            </PixelButton>
          </div>
        </div>
      )}

      {!job && step === "idle" && (
        <div>
          <PixelButton variant="ghost" onClick={() => setStep("form")}>
            Add a job posting
          </PixelButton>
        </div>
      )}

      {step === "form" && (
        <div className="flex flex-col gap-3">
          <JobPostingForm
            onExtracted={(_text, s) => {
              setSummary(s);
              setStep("confirm");
            }}
          />
          <div>
            <PixelButton variant="ghost" size="sm" onClick={() => setStep("idle")}>
              Cancel
            </PixelButton>
          </div>
        </div>
      )}

      {step === "confirm" && summary && (
        <div className="flex flex-col gap-3">
          {error && (
            <p role="alert" className="px-box px-box--red px-3 py-2 text-base text-red">
              {error}
            </p>
          )}
          <RoleSummaryConfirm summary={summary} confirmLabel="Use this role" onBack={() => setStep("form")} onConfirm={confirm} />
        </div>
      )}
    </section>
  );
}
