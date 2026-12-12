import { describe, expect, it } from "vitest";
import { FAIRNESS_RULE } from "@/lib/live/fairness";
import { engineSystemPrompt } from "@/lib/live/engine/prompt";
import { DEFAULT_SETTINGS } from "@/lib/live/types";
import { readFileSync } from "node:fs";
import path from "node:path";

describe("the interview never judges the person, only the work", () => {
  it("the rule names every thing it rules out", () => {
    for (const word of ["accent", "pronunciation", "eye contact", "emotions", "how they look", "personality", "age", "speech recognition"]) expect(FAIRNESS_RULE).toContain(word);
    expect(FAIRNESS_RULE).toMatch(/typed gets exactly the same interview/);
  });

  it("is in the interviewer's instructions in both modes", () => {
    for (const mode of ["realistic", "learning"] as const) {
      expect(engineSystemPrompt({ ...DEFAULT_SETTINGS, mode })).toContain(FAIRNESS_RULE);
    }
  });

  it("is in the feedback instructions", () => {
    const src = readFileSync(path.join(import.meta.dirname, "../../src/app/api/live/feedback/route.ts"), "utf8");
    expect(src).toContain("FAIRNESS_RULE");
  });

  it("the interviewer is told its words are spoken aloud", () => {
    expect(engineSystemPrompt(DEFAULT_SETTINGS)).toMatch(/spoken aloud/);
  });
});

describe("no raw audio or video is kept, by construction", () => {
  const files = ["src/lib/voice/browserStt.ts", "src/lib/voice/turnController.ts", "src/lib/voice/useVoiceLoop.ts", "src/lib/live/useMediaDevices.ts", "src/components/live/Tiles.tsx", "src/components/live/DevicePreview.tsx"];
  it.each(files)("%s never records, stores or uploads media", (f) => {
    const src = readFileSync(path.join(import.meta.dirname, "../..", f), "utf8");
    expect(src).not.toMatch(/MediaRecorder|createMediaStreamDestination|AudioWorklet|FileReader|canvas\.toBlob|toDataURL|indexedDB/);
    expect(src).not.toMatch(/fetch\([^)]*(audio|video|stream)/i);
  });
  it("nothing in the voice code posts audio or video to the server", () => {
    const src = readFileSync(path.join(import.meta.dirname, "../../src/lib/voice/useVoiceLoop.ts"), "utf8");
    expect(src).not.toMatch(/postJson|fetch\(/);
  });
});
