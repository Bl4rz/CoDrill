"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { MONACO_THEME, defineMonacoTheme } from "@/lib/monaco-theme";
import type { RunnerStatus } from "@/lib/live/pyRunner";
import { CheckTestsIcon, PlayIcon, ShareIcon } from "./icons";

// Monaco is heavy and only the interview room needs it, so it loads on demand.
const Editor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => <div className="h-full bg-shade p-4 font-mono text-sm text-mute">Loading the editor...</div>,
});

const RUNTIME_TEXT: Record<RunnerStatus, string> = {
  idle: "Python: not started",
  downloading: "Python: downloading (first run only)...",
  starting: "Python: starting...",
  ready: "Python: ready",
  failed: "Python: unavailable",
};

export function EditorPanel({
  code,
  onChange,
  readOnly,
  shared,
  runner,
  running,
  onRunScript,
  onRunTests,
}: {
  code: string;
  onChange: (value: string) => void;
  readOnly: boolean;
  shared: boolean;
  runner: RunnerStatus;
  running: "script" | "tests" | null;
  onRunScript: () => void;
  onRunTests: () => void;
}) {
  const [family] = useState(() => {
    const f = typeof window === "undefined" ? "" : getComputedStyle(document.documentElement).getPropertyValue("--f-code").trim();
    return f ? `${f}, monospace` : "monospace";
  });
  const busy = running !== null;
  return (
    <section aria-label="Code editor" className="flex h-full min-h-0 flex-col bg-shade">
      <div className="flex flex-wrap items-center gap-2 border-b-[3px] border-line bg-ink-3 px-3 py-2">
        <span className="font-mono text-sm text-paper">solution.py</span>
        {shared && (
          <span
            className="inline-flex items-center gap-1.5 bg-amber px-2 py-0.5 font-display text-xs font-bold uppercase tracking-widest text-ink"
            title="The interviewer can see this editor's code and your run results. It can't see your screen."
          >
            <ShareIcon size={14} /> Shared with interviewer
          </span>
        )}
        <span className="ml-auto text-xs text-mute" role="status">
          {RUNTIME_TEXT[runner]}
        </span>
        <button
          type="button"
          onClick={onRunScript}
          disabled={busy || readOnly}
          className="inline-flex min-h-9 items-center gap-1.5 border-2 border-line bg-ink px-3 text-sm font-medium hover:border-amber hover:text-amber disabled:cursor-not-allowed disabled:opacity-50"
          title="Run your file and see what it prints"
        >
          <PlayIcon size={14} /> {running === "script" ? "Running..." : "Run"}
        </button>
        <button
          type="button"
          onClick={onRunTests}
          disabled={busy || readOnly}
          className="inline-flex min-h-9 items-center gap-1.5 border-2 border-amber bg-amber px-3 text-sm font-bold text-ink hover:bg-amber-l disabled:cursor-not-allowed disabled:opacity-50"
          title="Run your function against the test cases"
        >
          <CheckTestsIcon size={14} /> {running === "tests" ? "Testing..." : "Run tests"}
        </button>
      </div>
      <div className="min-h-0 flex-1">
        <Editor
          height="100%"
          language="python"
          theme={MONACO_THEME}
          beforeMount={defineMonacoTheme}
          value={code}
          onChange={(v) => onChange(v ?? "")}
          options={{
            fontSize: 14,
            fontFamily: family,
            fontLigatures: false,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            padding: { top: 12 },
            renderLineHighlight: "none",
            guides: { indentation: false },
            cursorStyle: "block",
            cursorBlinking: "solid",
            smoothScrolling: false,
            readOnly,
            automaticLayout: true,
            tabSize: 4,
            insertSpaces: true,
            wordWrap: "on",
            overviewRulerBorder: false,
            scrollbar: { verticalScrollbarSize: 12, horizontalScrollbarSize: 12 },
            accessibilitySupport: "auto",
          }}
        />
      </div>
    </section>
  );
}
