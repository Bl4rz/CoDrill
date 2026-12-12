import { describe, expect, it } from "vitest";
import { clearSession, isResumable, loadSession, newSession, saveSession, SESSION_KEY, type KeyValueStore } from "@/lib/live/storage";
import { getProblem } from "@/lib/live/problems";
import { DEFAULT_SETTINGS } from "@/lib/live/types";

function fakeStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const problem = getProblem("algo-two-sum")!;

describe("session recovery", () => {
  it("round-trips a session and starts with the starter code, no sharing and no media state", () => {
    const store = fakeStore();
    const s = newSession(DEFAULT_SETTINGS, problem, 1_000);
    expect(s.sharing).toBe(false);
    expect(s.code).toBe(problem.starterCode);
    s.code = "x = 1";
    s.messages.push({ id: "1", speaker: "candidate", text: "hello", at: 5 });
    expect(saveSession(s, store)).toBe(true);
    const back = loadSession(store)!;
    expect(back.code).toBe("x = 1");
    expect(back.messages[0].text).toBe("hello");
    // nothing that could be audio or video is ever part of the saved state
    expect(Object.keys(back).sort()).not.toContain("audio");
    expect(JSON.stringify(back)).not.toMatch(/blob:|data:audio|data:video/);
  });

  it("ignores corrupt or foreign data instead of crashing", () => {
    const store = fakeStore();
    store.setItem(SESSION_KEY, "{not json");
    expect(loadSession(store)).toBeNull();
    store.setItem(SESSION_KEY, JSON.stringify({ version: 99 }));
    expect(loadSession(store)).toBeNull();
    expect(loadSession(null)).toBeNull();
  });

  it("survives storage that refuses writes", () => {
    const s = newSession(DEFAULT_SETTINGS, problem);
    const full: KeyValueStore = { getItem: () => null, setItem: () => { throw new Error("quota"); }, removeItem: () => {} };
    expect(saveSession(s, full)).toBe(false);
    expect(saveSession(s, null)).toBe(false);
  });

  it("only offers to resume an active interview that has not run out", () => {
    const s = newSession(DEFAULT_SETTINGS, problem, 0);
    expect(isResumable(s, 10 * 60_000)).toBe(true);
    expect(isResumable(s, (30 + 25) * 60_000)).toBe(false);
    expect(isResumable({ ...s, status: "ended" }, 1000)).toBe(false);
    expect(isResumable(null)).toBe(false);
  });

  it("caps how much it keeps and can be cleared", () => {
    const store = fakeStore();
    const s = newSession(DEFAULT_SETTINGS, problem);
    s.messages = Array.from({ length: 500 }, (_, i) => ({ id: String(i), speaker: "candidate" as const, text: "m", at: i }));
    saveSession(s, store);
    expect(loadSession(store)!.messages).toHaveLength(200);
    clearSession(store);
    expect(loadSession(store)).toBeNull();
  });
});
