import type { BeforeMount } from "@monaco-editor/react";
import { PALETTE } from "@/lib/palette";

// The one Monaco theme for the whole site (the interview editor and Codrill Live share it).
export const MONACO_THEME = "codrill";
const hex = (color: string) => color.replace("#", "");

// The editor uses the same five flat colors as the rest of the site. Selection
// is solid paper with ink text rather than a translucent tint.
export const defineMonacoTheme: BeforeMount = (monaco) => {
  monaco.editor.defineTheme(MONACO_THEME, {
    base: "vs-dark",
    inherit: false,
    rules: [
      { token: "", foreground: hex(PALETTE.paper), background: hex(PALETTE.shade) },
      { token: "keyword", foreground: hex(PALETTE.green) },
      { token: "keyword.control", foreground: hex(PALETTE.green) },
      { token: "string", foreground: hex(PALETTE.amberL) },
      { token: "number", foreground: hex(PALETTE.amber) },
      { token: "comment", foreground: hex(PALETTE.mute), fontStyle: "italic" },
      { token: "type", foreground: hex(PALETTE.paper) },
      { token: "delimiter", foreground: hex(PALETTE.paper) },
    ],
    colors: {
      "editor.background": PALETTE.shade,
      "editor.foreground": PALETTE.paper,
      "editorLineNumber.foreground": PALETTE.mute,
      "editorLineNumber.activeForeground": PALETTE.amber,
      "editorCursor.foreground": PALETTE.amber,
      "editor.selectionBackground": PALETTE.line,
      "editor.selectionForeground": PALETTE.paper,
      "editor.inactiveSelectionBackground": PALETTE.ink3,
      "editor.lineHighlightBackground": PALETTE.shade,
      "editor.lineHighlightBorder": PALETTE.shade,
      "editorBracketMatch.background": PALETTE.shade,
      "editorBracketMatch.border": PALETTE.amber,
      "editorIndentGuide.background1": PALETTE.shade,
      "editorIndentGuide.activeBackground1": PALETTE.shade,
      "editorWhitespace.foreground": PALETTE.shade,
      "scrollbarSlider.background": PALETTE.line,
      "scrollbarSlider.hoverBackground": PALETTE.amber,
      "scrollbarSlider.activeBackground": PALETTE.amber,
      "editorWidget.background": PALETTE.ink2,
      "editorWidget.border": PALETTE.line,
      "editorSuggestWidget.background": PALETTE.ink2,
      "editorSuggestWidget.border": PALETTE.line,
      "editorSuggestWidget.selectedBackground": PALETTE.amber,
      "editorSuggestWidget.foreground": PALETTE.paper,
      "list.hoverBackground": PALETTE.ink3,
      "list.activeSelectionBackground": PALETTE.amber,
      "list.activeSelectionForeground": PALETTE.ink,
    },
  });
};

