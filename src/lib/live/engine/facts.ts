// What the system has actually observed about the candidate's code. The interviewer may state these as
// fact. Anything else about the code is an inference and has to be said as one.
import type { LiveProblem, RunResult, WorkspaceSnapshot } from "../types";

export interface Facts {
  testRuns: number;
  scriptRuns: number;
  /** The most recent run of either kind, or null if the candidate has never run anything */
  last: {
    kind: "tests" | "script";
    at: number;
    passed: number;
    total: number;
    timedOut: boolean;
    error: string | null;
    stdout: string;
    failures: { index: number; args: string; expected: string; actual: string | null; error: string | null }[];
  } | null;
  /** Highest number of tests that passed in one run */
  bestPassed: number;
  everAllPassed: boolean;
  /** Test runs in a row (most recent) that did not pass everything */
  consecutiveFailingRuns: number;
  /** The code is different from the starter code */
  codeWritten: boolean;
}

export const emptyFacts = (): Facts => ({
  testRuns: 0,
  scriptRuns: 0,
  last: null,
  bestPassed: 0,
  everAllPassed: false,
  consecutiveFailingRuns: 0,
  codeWritten: false,
});

/** Fold one finished run into the facts. */
export function recordRun(prev: Facts, run: RunResult, problem: LiveProblem, code: string): Facts {
  const total = run.kind === "tests" ? problem.tests.length : 0;
  const passed = run.tests.filter((t) => t.passed).length;
  const allPassed = run.kind === "tests" && !run.timedOut && !run.error && total > 0 && passed === total;
  return {
    testRuns: prev.testRuns + (run.kind === "tests" ? 1 : 0),
    scriptRuns: prev.scriptRuns + (run.kind === "script" ? 1 : 0),
    last: {
      kind: run.kind,
      at: run.at,
      passed,
      total,
      timedOut: run.timedOut,
      error: run.error ? run.error.slice(0, 2000) : null,
      stdout: run.stdout.slice(0, 2000),
      failures: run.tests
        .filter((t) => !t.passed)
        .slice(0, 5)
        .map((t) => {
          const test = problem.tests[t.index];
          return {
            index: t.index,
            args: JSON.stringify(test?.args ?? []).slice(0, 400),
            expected: JSON.stringify(test?.expected ?? null).slice(0, 400),
            actual: t.actual ? t.actual.slice(0, 400) : null,
            error: t.error ? t.error.slice(0, 600) : null,
          };
        }),
    },
    bestPassed: run.kind === "tests" ? Math.max(prev.bestPassed, passed) : prev.bestPassed,
    everAllPassed: prev.everAllPassed || allPassed,
    consecutiveFailingRuns: run.kind === "tests" ? (allPassed ? 0 : prev.consecutiveFailingRuns + 1) : prev.consecutiveFailingRuns,
    codeWritten: code.trim() !== problem.starterCode.trim(),
  };
}

export const lastRunPassedAll = (f: Facts): boolean =>
  !!f.last && f.last.kind === "tests" && !f.last.timedOut && !f.last.error && f.last.total > 0 && f.last.passed === f.last.total;

/** The facts in the shape the editor-sharing snapshot uses, so the old and new paths agree. */
export function lastRunForWorkspace(f: Facts): WorkspaceSnapshot["lastRun"] {
  const l = f.last;
  return l
    ? { kind: l.kind, passed: l.passed, total: l.total, error: l.error, stdout: l.stdout, timedOut: l.timedOut, failures: l.failures }
    : null;
}

// ---------------------------------------------------------------------------------------------------
// Claim checking. The model is told to state only what is in the facts, but a model can still say "all
// tests pass" after a run that failed, or before any run. These checks catch the common ways of doing
// that, so a false claim about the code never reaches the candidate. They are a safety net, not a proof.

export type ClaimKind = "claims-pass-without-evidence" | "claims-wrong-numbers" | "claims-success-without-evidence" | "claims-error-without-evidence";

export interface ClaimViolation {
  kind: ClaimKind;
  sentence: string;
}

const PASS_ALL = [
  /\b(all|every|each)\s+(of\s+)?(the\s+|your\s+)?(\d+\s+)?(test\s*cases?|tests?)\s+(are\s+|were\s+|have\s+|all\s+)*(pass(ed|es|ing)?|green|succeed(ed)?)\b/i,
  /\b(test\s*cases?|tests?)\s+(all\s+)?(are\s+)?(now\s+)?(pass(ed|es|ing)?|green)\b/i,
  /\bpass(es|ed)?\s+(all|every)\s+(of\s+)?(the\s+|your\s+)?(test|case)/i,
  /\bpassing\s+(all|every)\b/i,
];
const SUCCESS = [
  /\b(your\s+)?(code|solution|function|program|script|it)\s+(ran|runs|works|worked|executes|executed|compiles|compiled)\s+(successfully|fine|correctly|without\s+(any\s+)?(errors?|issues?|problems?))\b/i,
  /\b(code|solution|function)\s+(is\s+)?(correct|working|right)\b/i,
  /\bno\s+(errors?|exceptions?|failures?|failing\s+tests?)\b/i,
];
const ERROR_CLAIM = [
  /\b(your\s+)?(code|solution|function)\s+(throws|raised|raises|crashed|crashes|fails|failed)\b/i,
  /\b(the\s+)?(test|tests)\s+(is|are|was|were)\s+(still\s+)?fail(ing|ed)\b/i,
  /\bit\s+(raised|threw|throws)\s+an?\s+\w*(error|exception)\b/i,
];
const COUNT = /\b(\d+)\s*(?:of|\/|out of)\s*(\d+)\s+(?:test|tests|cases)\b/gi;

const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).filter(Boolean);

/**
 * `visible` is false when the candidate has not shared the workspace: the interviewer then knows no results at all,
 * so it may not state any. When visible, what it says must agree with `facts`.
 */
export function checkClaims(message: string, facts: Facts, visible: boolean): ClaimViolation[] {
  const out: ClaimViolation[] = [];
  const last = facts.last;
  const ranTests = visible && last?.kind === "tests";
  const clean = visible && ranTests && lastRunPassedAll(facts);
  const failing = visible && last !== null && (last.error !== null || last.timedOut || (last.kind === "tests" && last.passed < last.total));

  for (const s of sentences(message)) {
    // A question or a conditional is not a claim ("will all the tests pass?", "if it passes all tests").
    const isQuestion = s.trim().endsWith("?");
    const conditional = /\b(if|when|once|until|whether|should|would|could|try|make sure|let's see|let us see|check|see if)\b/i.test(s);
    if (isQuestion || conditional) continue;

    if (PASS_ALL.some((r) => r.test(s)) && !clean) out.push({ kind: "claims-pass-without-evidence", sentence: s });
    else if (SUCCESS.some((r) => r.test(s)) && !(visible && last && !failing)) out.push({ kind: "claims-success-without-evidence", sentence: s });
    else if (ERROR_CLAIM.some((r) => r.test(s)) && !(visible && failing)) out.push({ kind: "claims-error-without-evidence", sentence: s });

    for (const m of s.matchAll(COUNT)) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      if (!ranTests || last!.passed !== a || last!.total !== b) out.push({ kind: "claims-wrong-numbers", sentence: s });
    }
  }
  // The same sentence can trip two rules.
  return out.filter((v, i) => out.findIndex((w) => w.sentence === v.sentence) === i);
}

/** Last resort: drop the sentences that made a claim the facts do not support. */
export function sanitizeClaims(message: string, violations: ClaimViolation[]): string {
  if (violations.length === 0) return message;
  const bad = new Set(violations.map((v) => v.sentence));
  const kept = sentences(message).filter((s) => !bad.has(s));
  const body = kept.join(" ").trim();
  const note = "I haven't seen a verified result for that yet.";
  return body ? `${body} ${note}`.trim() : note;
}
