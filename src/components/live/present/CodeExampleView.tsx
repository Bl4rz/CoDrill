"use client";

import type { CodeExample } from "@/lib/live/present/codeExamples";
import { StepPlayer } from "./StepPlayer";
import type { Step } from "@/lib/live/present/steps";

interface View {
  code: string[];
  from: number;
  to: number;
}

/** Annotated code, one note at a time. The code and the notes are fixed text, shown as text. */
export function CodeExampleView({ example }: { example: CodeExample }) {
  const steps: Step<View>[] = example.notes.map((n) => ({
    title: `Lines ${n.lines[0] + 1}${n.lines[1] > n.lines[0] ? ` to ${n.lines[1] + 1}` : ""}`,
    explain: n.text,
    view: { code: example.code, from: n.lines[0], to: n.lines[1] },
  }));
  return (
    <StepPlayer
      steps={steps}
      label={`${example.title}, annotated`}
      render={(v) => (
        <pre className="overflow-x-auto font-mono text-sm leading-6" aria-label="Code">
          {v.code.map((line, i) => {
            const on = i >= v.from && i <= v.to;
            return (
              <span key={i} className={`flex whitespace-pre ${on ? "bg-amber text-ink" : "text-paper"}`}>
                <span className={`inline-block w-8 shrink-0 select-none pr-2 text-right ${on ? "text-ink" : "text-mute"}`}>{i + 1}</span>
                {line || " "}
              </span>
            );
          })}
        </pre>
      )}
    />
  );
}
