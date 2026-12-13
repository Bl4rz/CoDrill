"use client";

// The person's voice choices, kept on their device. A tiny shared store, so the interviewer's voice engines
// (which are not React components) read the same speed the settings panel shows.
import { useSyncExternalStore } from "react";
import type { VoiceMode } from "./types";

// v2: the default way of talking changed from push-to-talk to hands-free. The old key also stored "push" for
// anyone who had only moved the speed slider, so it is read for the speed alone and the mode starts fresh.
const KEY = "codrill:voice-prefs:v2";
const OLD_KEY = "codrill:voice-prefs";
export const MIN_SPEED = 0.7;
export const MAX_SPEED = 1.5;

export interface VoicePrefs {
  /** 1 is the voice's natural pace */
  speed: number;
  mode: VoiceMode;
}

/**
 * Hands-free: unmute and talk, mute and the interviewer cannot hear you, like a call. It is only used where the
 * browser's recognizer is dependable (see support.ts); anywhere else the room quietly uses push-to-talk instead.
 */
export const DEFAULT_PREFS: VoicePrefs = { speed: 1, mode: "continuous" };

export function clampSpeed(n: unknown): number {
  const v = typeof n === "number" && Number.isFinite(n) ? n : 1;
  return Math.round(Math.min(MAX_SPEED, Math.max(MIN_SPEED, v)) * 20) / 20;
}

export function parsePrefs(raw: string | null): VoicePrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const j = JSON.parse(raw) as Partial<VoicePrefs>;
    return { speed: clampSpeed(j.speed), mode: j.mode === "push" ? "push" : "continuous" };
  } catch {
    return DEFAULT_PREFS;
  }
}

let prefs: VoicePrefs = DEFAULT_PREFS;
/** The mode is only written to storage once the person has picked one, so moving the speed slider never fixes it. */
let modeChosen = false;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const current = localStorage.getItem(KEY);
    if (current) {
      prefs = parsePrefs(current);
      modeChosen = typeof (JSON.parse(current) as { mode?: unknown }).mode === "string";
    } else {
      prefs = { ...DEFAULT_PREFS, speed: parsePrefs(localStorage.getItem(OLD_KEY)).speed };
    }
  } catch {
    prefs = DEFAULT_PREFS;
  }
}

export function getVoicePrefs(): VoicePrefs {
  load();
  return prefs;
}

export function setVoicePrefs(patch: Partial<VoicePrefs>) {
  load();
  if (patch.mode !== undefined) modeChosen = true;
  prefs = { speed: clampSpeed(patch.speed ?? prefs.speed), mode: patch.mode ?? prefs.mode };
  try {
    localStorage.setItem(KEY, JSON.stringify(modeChosen ? prefs : { speed: prefs.speed }));
  } catch {
    // private mode: the choice lasts for this visit only
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useVoicePrefs(): VoicePrefs {
  return useSyncExternalStore(subscribe, getVoicePrefs, () => DEFAULT_PREFS);
}
