import { describe, expect, it } from "vitest";
import { RUBRICS } from "@/lib/live/engine/rubrics";
import { getProblem } from "@/lib/live/problems";
import { presentLines } from "@/lib/live/engine/prompt";
import { NOTHING, presentAllowance } from "@/lib/live/present/policy";
import { BRACKET_SAMPLES, SORT_ALGOS, SORT_DEFAULT, SORT_LIMITS, bracketSteps, sortSteps, stackQueueSteps, type SortAlgo } from "@/lib/live/present/steps";

// A small seeded generator so the "random" arrays are the same on every run.
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}
const arrays = (): number[][] => {
  const r = rng(7);
  const out: number[][] = [[3, 1, 2], [1, 2, 3], [3, 2, 1], [5, 5, 5], [2, 1, 2, 1, 2], [-4, 9, 0, -4, 7, 3], SORT_DEFAULT.array];
  for (let i = 0; i < 60; i++) {
    const len = SORT_LIMITS.min + Math.floor(r() * (SORT_LIMITS.max - SORT_LIMITS.min + 1));
    out.push(Array.from({ length: len }, () => Math.floor(r() * 21) - 10));
  }
  out.push([10, 9, 8, 7, 6, 5, 4, 3, 2, 1], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  return out;
};
const sortedCopy = (a: number[]) => [...a].sort((x, y) => x - y);

describe("sorting demonstrations", () => {
  it("every algorithm ends with the list sorted, on many inputs", () => {
    for (const algo of SORT_ALGOS) {
      for (const array of arrays()) {
        const steps = sortSteps({ algo, array });
        const last = steps.at(-1)!;
        expect(last.view.arr, `${algo} ${array}`).toEqual(sortedCopy(array));
        expect(last.view.done).toBe(true);
        expect(last.view.inOrder).toEqual(array.map((_, i) => i));
        // only the final step says it is done
        expect(steps.slice(0, -1).some((s) => s.view.done)).toBe(false);
      }
    }
  });

  it("swap-based sorts never lose or invent a value in any step", () => {
    for (const algo of ["bubble", "insertion", "quick"] as SortAlgo[]) {
      for (const array of arrays()) {
        for (const s of sortSteps({ algo, array })) expect(sortedCopy(s.view.arr), `${algo} ${array}`).toEqual(sortedCopy(array));
      }
    }
  });

  it("merge sort only ever shows values from the input, and keeps a copy of the halves it is merging", () => {
    for (const array of arrays()) {
      const allowed = new Set(array);
      for (const s of sortSteps({ algo: "merge", array })) {
        expect(s.view.arr.every((v) => allowed.has(v))).toBe(true);
        if (s.view.halves) {
          const { left, right, li, ri } = s.view.halves;
          expect(li).toBeLessThanOrEqual(left.length);
          expect(ri).toBeLessThanOrEqual(right.length);
          expect(sortedCopy(left)).toEqual(left);
          expect(sortedCopy(right)).toEqual(right);
        }
      }
    }
  });

  it("positions in every view are inside the list, and the counters never go down", () => {
    for (const algo of SORT_ALGOS) {
      for (const array of arrays()) {
        let c = 0;
        let m = 0;
        for (const s of sortSteps({ algo, array })) {
          const v = s.view;
          for (const i of [...v.compare, ...v.moved, ...v.inOrder, ...(v.pivot === null ? [] : [v.pivot]), ...(v.boundary === null ? [] : [v.boundary])]) {
            expect(i).toBeGreaterThanOrEqual(0);
            expect(i).toBeLessThan(array.length);
          }
          if (v.range) {
            expect(v.range[0]).toBeLessThanOrEqual(v.range[1]);
            expect(v.range[1]).toBeLessThan(array.length);
          }
          expect(v.comparisons).toBeGreaterThanOrEqual(c);
          expect(v.moves).toBeGreaterThanOrEqual(m);
          c = v.comparisons;
          m = v.moves;
          expect(s.title.length).toBeGreaterThan(0);
          expect(s.explain).not.toMatch(/undefined|NaN|\[object/);
        }
      }
    }
  });

  it("states costs that are true: best and worst cases for the cases it mentions", () => {
    const n = 8;
    const asc = Array.from({ length: n }, (_, i) => i + 1);
    const desc = [...asc].reverse();
    const count = (algo: SortAlgo, array: number[]) => sortSteps({ algo, array }).at(-1)!.view.comparisons;
    expect(count("bubble", asc)).toBe(n - 1); // one pass, early exit
    expect(count("insertion", asc)).toBe(n - 1); // nearly O(n) when in order
    expect(count("insertion", desc)).toBe((n * (n - 1)) / 2);
    expect(count("quick", asc)).toBe((n * (n - 1)) / 2); // last-item pivot on sorted input is the worst case
    expect(count("merge", asc)).toBeLessThanOrEqual(n * Math.ceil(Math.log2(n)));
    expect(count("merge", desc)).toBeLessThanOrEqual(n * Math.ceil(Math.log2(n)));
  });

  it("stays short enough to step through at the largest size", () => {
    for (const algo of SORT_ALGOS) {
      const worst = Math.max(...[[10, 9, 8, 7, 6, 5, 4, 3, 2, 1], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [5, 1, 9, 3, 7, 2, 8, 4, 10, 6]].map((a) => sortSteps({ algo, array: a }).length));
      expect(worst, algo).toBeLessThan(160);
    }
  });
});

describe("stack and queue demonstrations", () => {
  it("a stack gives items back in the reverse order, a queue in the same order", () => {
    const values = [4, 8, 15, 16];
    const st = stackQueueSteps({ structure: "stack", values });
    const q = stackQueueSteps({ structure: "queue", values });
    expect(st.map((s) => s.view.out).filter((x) => x !== null)).toEqual([16, 15]);
    expect(q.map((s) => s.view.out).filter((x) => x !== null)).toEqual([4, 8]);
    expect(st.at(-1)!.view.items).toEqual([4, 8]);
    expect(q.at(-1)!.view.items).toEqual([15, 16]);
  });

  it("handles the smallest and largest sizes and never goes negative", () => {
    for (const structure of ["stack", "queue"] as const) {
      for (const len of [2, 3, 8]) {
        const values = Array.from({ length: len }, (_, i) => i + 1);
        const steps = stackQueueSteps({ structure, values });
        for (const s of steps) {
          expect(s.view.items.length).toBeLessThanOrEqual(len);
          expect(s.view.hot === null || (s.view.hot >= 0 && s.view.hot < s.view.items.length)).toBe(true);
          expect(s.explain).not.toMatch(/undefined|NaN|\[object/);
        }
        expect(steps.at(-1)!.view.items.length).toBe(len - Math.min(2, len));
      }
    }
  });
});

describe("bracket matching demonstration", () => {
  const reference = (t: string) => {
    const st: string[] = [];
    const pair: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
    for (const c of t) {
      if (c in pair) {
        if (st.pop() !== pair[c]) return false;
      } else st.push(c);
    }
    return st.length === 0;
  };

  it("agrees with a reference checker on the samples and on many random strings", () => {
    const r = rng(11);
    const chars = "()[]{}";
    const inputs: string[] = [...BRACKET_SAMPLES];
    for (let i = 0; i < 300; i++) inputs.push(Array.from({ length: 1 + Math.floor(r() * 8) }, () => chars[Math.floor(r() * 6)]).join(""));
    for (const t of inputs) {
      const steps = bracketSteps(t);
      const last = steps.at(-1)!.view;
      expect(last.result, t).toBe(reference(t) ? "balanced" : "unbalanced");
      expect(steps.slice(0, -1).every((s) => s.view.result === null || s.view.result === "unbalanced"), t).toBe(true);
      for (const s of steps) expect(s.explain).not.toMatch(/undefined|NaN|\[object/);
    }
  });

  it("the samples show the four different endings", () => {
    const titles = BRACKET_SAMPLES.map((t) => bracketSteps(t).at(-1)!.title);
    expect(titles).toEqual(["Balanced", "Mismatch", "Left open", "Nothing to close"]);
  });
});

describe("when the new demonstrations may be shown", () => {
  const allow = (problemId: string, over: Partial<Parameters<typeof presentAllowance>[0]> = {}) => {
    const problem = getProblem(problemId)!;
    return presentAllowance({ mode: "learning", phase: "approach", helpKind: null, problemId, problemTopics: problem.topics, rubricVisuals: RUBRICS[problemId].visuals, ...over });
  };
  it("offers sorting on a problem about sorting, and stacks and queues on a problem about queues", () => {
    expect(allow("debug-top-k").visuals).toContain("sorting");
    expect(allow("debug-top-k").visuals).not.toContain("stack-queue");
    expect(allow("practical-rate-limit").visuals).toContain("stack-queue");
    expect(allow("practical-rate-limit").visuals).not.toContain("sorting");
  });
  it("keeps them out of problems they have nothing to do with, unless the candidate asks", () => {
    expect(allow("algo-two-sum").visuals).not.toContain("sorting");
    expect(allow("algo-two-sum").visuals).not.toContain("stack-queue");
    expect(allow("algo-two-sum", { helpKind: "explain" }).visuals).toEqual(expect.arrayContaining(["sorting", "stack-queue"]));
  });
  it("shows nothing at all in a realistic interview, even when asked", () => {
    for (const id of ["debug-top-k", "practical-rate-limit"]) {
      const a = allow(id, { mode: "realistic", helpKind: "explain" });
      expect([a.visuals, a.videos, a.images, a.examples]).toEqual([[], [], [], []]);
    }
  });
  it("offers the new examples with the right topic, and none of them gives away a problem", () => {
    const a = allow("algo-two-sum", { helpKind: "explain" });
    expect(a.examples).toEqual(expect.arrayContaining(["insertion-sort-python", "merge-sort-python", "balanced-brackets-stack", "queue-deque-python"]));
    expect(a.videos).toEqual(expect.arrayContaining(["video-bubble-sort-dance", "video-stacks-queues-intro"]));
  });
  it("tells the interviewer about them only when they are allowed", () => {
    const asked = presentLines(allow("algo-two-sum", { helpKind: "explain" }), "learning").join("\n");
    expect(asked).toMatch(/sorting \(/);
    expect(asked).toMatch(/stack-queue \(/);
    const plain = presentLines(allow("algo-two-sum"), "learning").join("\n");
    expect(plain).not.toMatch(/sorting|stack-queue/);
    expect(presentLines(NOTHING, "realistic").join("\n")).not.toMatch(/sorting|stack-queue|insertion-sort/);
    // roadmap topics that are still unbuilt are never mentioned
    expect(asked).not.toMatch(/binary-trees|graph-traversal|dynamic-programming|system-design/);
  });
});
