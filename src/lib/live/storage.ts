// Session recovery for Codrill Live. The whole interview state (settings, conversation, code,
// whiteboard strokes) is kept in this browser's localStorage so a reload, a crash or a dropped
// connection doesn't lose it. It is never sent anywhere by this module, and it contains no audio
// or video: Codrill does not record either. Sharing the workspace is NOT restored on reload;
// the player has to turn it on again.
import { emptyFacts } from "./engine/facts";
import { initialEngine } from "./engine/state";
import type { LiveProblem, LiveSession, LiveSettings } from "./types";

export const SESSION_KEY = "codrill:live:session:v1";
/** An interview older than its length plus this is not offered for resuming. */
const GRACE_MS = 20 * 60 * 1000;
const MAX_MESSAGES = 200;
const MAX_STROKES = 600;

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function browserStore(): KeyValueStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // private mode or blocked storage
  }
}

export function newSession(settings: LiveSettings, problem: LiveProblem, now = Date.now()): LiveSession {
  return {
    version: 1,
    id: `live-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    settings,
    problemId: problem.id,
    startedAt: now,
    hintsUsed: [],
    messages: [],
    code: problem.starterCode,
    sharing: false,
    runs: [],
    strokes: [],
    status: "active",
    endedAt: null,
    updatedAt: now,
    engine: initialEngine(now),
    facts: emptyFacts(),
  };
}

function valid(x: unknown): x is LiveSession {
  if (!x || typeof x !== "object") return false;
  const s = x as Partial<LiveSession>;
  return (
    s.version === 1 &&
    typeof s.id === "string" &&
    typeof s.problemId === "string" &&
    typeof s.startedAt === "number" &&
    typeof s.code === "string" &&
    Array.isArray(s.messages) &&
    Array.isArray(s.strokes) &&
    Array.isArray(s.runs) &&
    Array.isArray(s.hintsUsed) &&
    !!s.settings &&
    (s.status === "active" || s.status === "ended")
  );
}

export function loadSession(store: KeyValueStore | null = browserStore()): LiveSession | null {
  if (!store) return null;
  try {
    const raw = store.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return valid(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Returns false if the browser refused (full or blocked storage), so the page can say so. */
export function saveSession(session: LiveSession, store: KeyValueStore | null = browserStore()): boolean {
  if (!store) return false;
  const trimmed: LiveSession = {
    ...session,
    messages: session.messages.slice(-MAX_MESSAGES),
    strokes: session.strokes.slice(-MAX_STROKES),
    updatedAt: Date.now(),
  };
  try {
    store.setItem(SESSION_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    return false;
  }
}

export function clearSession(store: KeyValueStore | null = browserStore()) {
  try {
    store?.removeItem(SESSION_KEY);
  } catch {
    // nothing to do
  }
}

/** Active, and still inside its time plus a short grace period. */
export function isResumable(session: LiveSession | null, now = Date.now()): session is LiveSession {
  if (!session || session.status !== "active") return false;
  return now < session.startedAt + session.settings.durationMinutes * 60_000 + GRACE_MS;
}

export const endsAt = (s: LiveSession) => s.startedAt + s.settings.durationMinutes * 60_000;
