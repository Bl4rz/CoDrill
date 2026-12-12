"use client";

// The person's voice choices, kept on their device. A tiny shared store, so the interviewer's voice engines
// (which are not React components) read the same speed the settings panel shows.
import { useSyncExternalStore } from "react";
import type { VoiceMode } from "./types";

const KEY = "codrill:voice-prefs";
export const MIN_SPEED = 0.7;
export const MAX_SPEED = 1.5;

export interface VoicePrefs {
  /** 1 is the voice's natural pace */
  speed: number;
  mode: VoiceMode;
}

export const DEFAULT_PREFS: VoicePrefs = { speed: 1, mode: "push" };

export function clampSpeed(n: unknown): number {
  const v = typeof n === "number" && Number.isFinite(n) ? n : 1;
  return Math.round(Math.min(MAX_SPEED, Math.max(MIN_SPEED, v)) * 20) / 20;
}

export function parsePrefs(raw: string | null): VoicePrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const j = JSON.parse(raw) as Partial<VoicePrefs>;
    return { speed: clampSpeed(j.speed), mode: j.mode === "continuous" ? "continuous" : "push" };
  } catch {
    return DEFAULT_PREFS;
  }
}

let prefs: VoicePrefs = DEFAULT_PREFS;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    prefs = parsePrefs(localStorage.getItem(KEY));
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
  prefs = { speed: clampSpeed(patch.speed ?? prefs.speed), mode: patch.mode ?? prefs.mode };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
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
