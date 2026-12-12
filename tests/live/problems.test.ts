import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { PROBLEMS } from "@/lib/live/problems";
import { SOLUTIONS } from "@/lib/live/solutions";
import { PY_HARNESS } from "@/lib/live/harness";

const hasPython = spawnSync("python3", ["--version"]).status === 0;

interface Judged {
  error: string | null;
  tests: { index: number; passed: boolean; actual: string | null; error: string | null }[];
}

/** Run code through the very same harness the browser uses, under real Python. */
function judge(code: string, fn: string, tests: unknown): Judged {
  const driver = `${PY_HARNESS}\nimport sys, json\ndata = json.load(sys.stdin)\nprint(__codrill_run_tests(data["code"], data["fn"], json.dumps(data["tests"])))\n`;
  const res = spawnSync("python3", ["-I", "-c", driver], {
    input: JSON.stringify({ code, fn, tests }),
    encoding: "utf8",
    timeout: 20000,
  });
  if (res.status !== 0) throw new Error(`python failed: ${res.stderr}`);
  return JSON.parse(res.stdout) as Judged;
}

describe.skipIf(!hasPython)("Codrill Live problem bank", () => {
  it("has one problem for every interview type and difficulty", () => {
    const keys = new Set(PROBLEMS.map((p) => `${p.type}:${p.difficulty}`));
    expect(keys.size).toBe(9);
    expect(new Set(PROBLEMS.map((p) => p.id)).size).toBe(PROBLEMS.length);
  });

  for (const problem of PROBLEMS) {
    describe(problem.id, () => {
      it("has a reference solution that passes every test", () => {
        const solution = SOLUTIONS[problem.id];
        expect(solution, "missing reference solution").toBeTruthy();
        const result = judge(solution, problem.functionName, problem.tests);
        expect(result.error).toBeNull();
        const failed = result.tests.filter((t) => !t.passed);
        expect(failed, JSON.stringify(failed)).toEqual([]);
        expect(result.tests).toHaveLength(problem.tests.length);
      });

      it("starter code does not already pass", () => {
        const result = judge(problem.starterCode, problem.functionName, problem.tests);
        const passed = result.tests.filter((t) => t.passed).length;
        expect(passed).toBeLessThan(problem.tests.length);
      });

      it("starter code defines the function the tests call", () => {
        expect(problem.starterCode).toContain(`def ${problem.functionName}(`);
      });

      it("has examples, three hints, and no solution in the public data", () => {
        expect(problem.examples.length).toBeGreaterThan(0);
        expect(problem.hints).toHaveLength(3);
        // The public problem object must not carry the answer in any form.
        expect("solution" in problem).toBe(false);
        expect(JSON.stringify(problem)).not.toContain(SOLUTIONS[problem.id]);
      });
    });
  }

  it("reports syntax errors, missing functions and exceptions without crashing", () => {
    const syntax = judge("def two_sum(:\n  pass", "two_sum", [{ args: [[1], 1], expected: [] }]);
    expect(syntax.error).toMatch(/SyntaxError/);
    const missing = judge("x = 1", "two_sum", [{ args: [[1], 1], expected: [] }]);
    expect(missing.error).toMatch(/Define a function named two_sum/);
    const raising = judge("def f(a):\n    return 1 / 0", "f", [{ args: [1], expected: 1 }]);
    expect(raising.tests[0].passed).toBe(false);
    expect(raising.tests[0].error).toMatch(/ZeroDivisionError/);
  });

  it("gives each test a fresh copy of its arguments", () => {
    const code = "def f(xs):\n    xs.append(1)\n    return len(xs)";
    const result = judge(code, "f", [
      { args: [[]], expected: 1 },
      { args: [[]], expected: 1 },
    ]);
    expect(result.tests.map((t) => t.passed)).toEqual([true, true]);
  });

  it("does not treat True as 1", () => {
    const result = judge("def f():\n    return 1", "f", [{ args: [], expected: true }]);
    expect(result.tests[0].passed).toBe(false);
  });
});

describe.skipIf(!hasPython)("traceback handling", () => {
  it("keeps the final error line for runaway recursion", () => {
    const result = judge("def f(n):\n    return f(n + 1)", "f", [{ args: [1], expected: 1 }]);
    const error = result.tests[0].error ?? "";
    expect(error).toMatch(/RecursionError/);
    expect(error).toMatch(/more calls/);
    expect(error.length).toBeLessThan(2001);
  });
});


describe.skipIf(!hasPython)("how results are shown", () => {
  it("shows returned values the way Python writes them", () => {
    const result = judge("def f():\n    return [True, None, 'x']", "f", [{ args: [], expected: [false] }]);
    expect(result.tests[0].actual).toBe("[True, None, 'x']");
  });
});
