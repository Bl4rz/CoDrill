"use client";

import { useState } from "react";
import Editor from "@monaco-editor/react";
import { MONACO_THEME, defineMonacoTheme } from "@/lib/monaco-theme";
import { CodeLanguage } from "@/lib/types";

const LANGUAGE_LABELS: Record<CodeLanguage, string> = {
  javascript: "JavaScript",
  python: "Python",
  java: "Java",
};

const STARTER_SNIPPETS: Record<CodeLanguage, string> = {
  javascript: "function solve() {\n  \n}\n",
  python: "def solve():\n    pass\n",
  java: "class Solution {\n    \n}\n",
};

export function CodeEditor({
  language,
  onLanguageChange,
  value,
  onChange,
}: {
  language: CodeLanguage;
  onLanguageChange: (lang: CodeLanguage) => void;
  value: string;
  onChange: (value: string) => void;
}) {
  // Monaco needs the real family name, not a CSS variable reference.
  const [fontFamily] = useState(() => {
    const family =
      typeof window === "undefined"
        ? ""
        : getComputedStyle(document.documentElement).getPropertyValue("--f-code").trim();
    return family ? `${family}, monospace` : "monospace";
  });

  return (
    <div className="flex flex-col border-[3px] border-line">
      <div className="flex flex-wrap gap-2 border-b-[3px] border-line bg-ink-2 p-2">
        {(Object.keys(LANGUAGE_LABELS) as CodeLanguage[]).map((lang) => (
          <button
            key={lang}
            type="button"
            aria-pressed={lang === language}
            onClick={() => {
              if (lang !== language && (!value || value === STARTER_SNIPPETS[language])) {
                onChange(STARTER_SNIPPETS[lang]);
              }
              onLanguageChange(lang);
            }}
            className={`phase min-h-11 uppercase tracking-widest hover:text-amber ${lang === language ? "on hover:text-ink" : ""}`}
          >
            {LANGUAGE_LABELS[lang]}
          </button>
        ))}
      </div>
      <Editor
        height="420px"
        theme={MONACO_THEME}
        beforeMount={defineMonacoTheme}
        language={language}
        value={value || STARTER_SNIPPETS[language]}
        onChange={(v) => onChange(v ?? "")}
        options={{
          fontSize: 14,
          fontFamily,
          fontLigatures: false,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          padding: { top: 16 },
          renderLineHighlight: "none",
          guides: { indentation: false },
          cursorStyle: "block",
          cursorBlinking: "solid",
          cursorSmoothCaretAnimation: "off",
          smoothScrolling: false,
          overviewRulerBorder: false,
          hideCursorInOverviewRuler: true,
          scrollbar: { verticalScrollbarSize: 12, horizontalScrollbarSize: 12 },
        }}
      />
    </div>
  );
}
