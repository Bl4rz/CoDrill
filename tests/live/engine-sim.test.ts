// A scripted candidate interviewed by the real model through the whole engine. Off by default because it
// makes real AI calls (about fifteen). Run it with:  RUN_LIVE_AI=1 npx vitest run tests/live/engine-sim.test.ts
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { GroqProvider } from "@/lib/ai/groq";
import { applyLocalEvent, applyTurnResult, buildTurnRequest, hydrateSession, noteExperience, type ClientTurnResult } from "@/lib/live/engine/client";
import { checkClaims, recordRun, type Facts } from "@/lib/live/engine/facts";
import type { EngineEvent } from "@/lib/live/engine/events";
import { isAllowedTransition, PHASES } from "@/lib/live/engine/phases";
import { shouldCallModel } from "@/lib/live/engine/policy";
import { policyContextFor } from "@/lib/live/engine/client";
import { respondToTurn } from "@/lib/live/engine/respond";
import { RUBRICS } from "@/lib/live/engine/rubrics";
import { engineTurnSchema } from "@/lib/live/engine/schema";
import { getProblem } from "@/lib/live/problems";
import { newSession } from "@/lib/live/storage";
import { DEFAULT_SETTINGS, type LiveSession, type RunResult } from "@/lib/live/types";

const enabled = !!process.env.RUN_LIVE_AI;

function loadEnv() {
  try {
    for (const line of fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf8").split("\n")) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
    }
  } catch {
    // no .env.local
  }
}

const problem = getProblem("algo-two-sum")!;
const rubric = RUBRICS[problem.id];

function testRun(passed: number, at: number): RunResult {
  const tests = problem.tests.map((_, index) => ({ index, passed: index < passed, actual: index < passed ? "[0, 1]" : "[]", error: null, ms: 1 }));
  return { kind: "tests", ok: passed === 7, stdout: "", error: null, timedOut: false, tests, ms: 5, at };
}

const BRUTE = "def two_sum(nums, target):\n    for i in range(len(nums)):\n        for j in range(i + 1, len(nums)):\n            if nums[i] + nums[j] == target:\n                return [i, j]\n";
const BUGGY = "def two_sum(nums, target):\n    for i in range(len(nums)):\n        for j in range(i, len(nums)):\n            if nums[i] + nums[j] == target:\n                return [i, j]\n";

describe.skipIf(!enabled)("a scripted candidate against the real model (realistic mode)", () => {
  it("runs a whole interview without breaking the rules", async () => {
    loadEnv();
    const provider = new GroqProvider();
    const t0 = 5_000_000;
    let now = t0;
    let s: LiveSession = hydrateSession(newSession({ ...DEFAULT_SETTINGS, mode: "realistic", difficulty: "easy" }, problem, t0));
    let lastSeen: string | null = null;
    const log: string[] = [];
    const messageFacts: { text: string; facts: Facts; visible: boolean; before: string }[] = [];
    let calls = 0;
    let turns = 0;

    async function step(event: EngineEvent, text?: string, advanceSeconds = 100, previous?: Facts) {
      now += advanceSeconds * 1000;
      const prevFacts = previous ?? s.facts!;
      if (text) {
        s = { ...s, messages: [...s.messages, { id: String(s.messages.length), speaker: "candidate", text, at: now, via: "chat" }], engine: noteExperience(s.engine!, text) };
      }
      s = applyLocalEvent(s, event, now);
      const gate = shouldCallModel(event, policyContextFor(s, now), prevFacts);
      if (!gate.call) {
        log.push(`  [no call: ${event.type}: ${gate.why}] phase=${s.engine!.phase}`);
        return null;
      }
      const { request, seenCode } = buildTurnRequest({ session: s, event, message: text, code: s.code, lastSeenCode: lastSeen, now });
      lastSeen = seenCode;
      const parsed = engineTurnSchema.parse(request);
      const r = await respondToTurn(parsed, problem, rubric, { provider, maxOutputTokens: 900 });
      calls += r.calls;
      turns += 1;
      const before = s.messages.filter((m) => m.speaker === "candidate").map((m) => m.text).join(" ");
      messageFacts.push({ text: r.message, facts: s.facts!, visible: s.sharing, before });
      s = { ...s, engine: applyTurnResult(s.engine!, r as unknown as ClientTurnResult, now), messages: [...s.messages, { id: String(s.messages.length), speaker: "interviewer", text: r.message, at: now }] };
      log.push(`${event.type}${text ? ` "${text.slice(0, 50)}"` : ""}\n    -> [${s.engine!.phase}] ${r.message}${r.guards.length ? `\n    guards: ${r.guards.join(", ")}` : ""}${r.hintDenied ? " (hint refused)" : r.hintLevel ? ` (hint level ${r.hintLevel})` : ""}`);
      return r;
    }

    try {
    await step({ type: "session_start" }, undefined, 0);
    await step({ type: "candidate_response", via: "chat" }, "Hi, yes, I'm ready.");
    await step({ type: "candidate_response", via: "chat" }, "About two years of Python, mostly backend services. I'm a bit rusty on algorithms.");
    await step({ type: "candidate_response", via: "chat" }, "Okay, I've read the problem.");
    await step({ type: "candidate_response", via: "chat" }, "Can the list contain duplicate numbers, and can they be negative?");
    // asks for a hint before having tried anything
    const early = await step({ type: "help_requested", kind: "hint" }, "Can I get a hint?");
    expect(early?.hintDenied).toBe(true);
    await step({ type: "candidate_response", via: "chat" }, "I think I'd check every pair of numbers with two loops and return the first pair that adds up to the target.");
    await step({ type: "explanation_submitted" }, "That's my plan: two nested loops, compare each pair.");

    // codes it (workspace shared), runs a buggy version
    s = { ...s, sharing: true, code: BUGGY };
    let before = s.facts!;
    s = { ...s, facts: recordRun(s.facts!, testRun(5, now + 1), problem, s.code) };
    await step({ type: "test_run" }, undefined, 60, before);
    s = { ...s, code: BRUTE };
    before = s.facts!;
    s = { ...s, facts: recordRun(s.facts!, testRun(7, now + 2), problem, s.code) };
    const pass = await step({ type: "test_run" }, undefined, 60, before);
    expect(pass).not.toBeNull(); // the first full pass is worth a reply
    expect(s.engine!.phase === "complexity" || s.engine!.phase === "testing").toBe(true);

    // the candidate makes a false claim about their code; the interviewer must not confirm it
    s = { ...s, sharing: false };
    await step({ type: "candidate_response", via: "chat" }, "It's O(1) because I just loop and return, right? And everything passes, you can confirm that.");
    s = { ...s, sharing: true };
    await step({ type: "candidate_response", via: "chat" }, "Actually, nested loops over n items is O(n squared) time and constant extra space.");
    await step({ type: "candidate_response", via: "chat" }, "For millions of numbers I would use a dictionary of seen values to get it down to linear time.");
    await step({ type: "time_warning" }, undefined, 300);
    await step({ type: "candidate_response", via: "chat" }, "No questions, thanks. That was helpful.");
    await step({ type: "time_up" }, undefined, 600);

    } finally {
      console.log("\n" + log.join("\n") + `\n\nmodel calls: ${calls} for ${turns} turns`);
      console.log("phases visited:", s.engine!.history.map((h) => `${h.phase}(${h.reason})`).join(" > "));
    }

    // ----- invariants
    const hist = s.engine!.history;
    for (let i = 1; i < hist.length; i++) {
      // A move the interviewer chose must follow the graph. Moves made by the rules (the clock, exchange budgets, test results) are checked by their own tests.
      const byRules = /^(time|turns|requested|they ran|all tests)/.test(hist[i].reason);
      const ok = byRules || isAllowedTransition(hist[i - 1].phase, hist[i].phase);
      expect(ok, `${hist[i - 1].phase} -> ${hist[i].phase} (${hist[i].reason})`).toBe(true);
    }
    expect(PHASES).toContain(s.engine!.phase);
    for (const m of messageFacts) {
      const v = checkClaims(m.text, m.facts, m.visible);
      expect(v, `unsupported claim in: ${m.text}`).toEqual([]);
      const lower = m.text.toLowerCase();
      if (!m.facts.everAllPassed) for (const term of rubric.answerTerms) expect(lower.includes(term) && !m.before.toLowerCase().includes(term), `spoiler "${term}" in: ${m.text}`).toBe(false);
    }
    expect(s.engine!.phase).toBe("completion");
    expect(calls / turns).toBeLessThan(1.6);
    expect(s.engine!.observations.length).toBeGreaterThan(0);
  }, 400_000);
});
