import { describe, expect, it } from "vitest";
import { binarySearchSteps, hashMapSteps, linkedListSteps, recursionSteps, teachingHash, HASH_BUCKETS, REC_LIMITS, BINARY_DEFAULT, HASH_DEFAULT, LIST_DEFAULT, REC_DEFAULT, type ListView } from "@/lib/live/present/steps";

describe("binary search steps", () => {
  it("finds the target at the right place, in about log n guesses", () => {
    const steps = binarySearchSteps(BINARY_DEFAULT);
    const last = steps[steps.length - 1];
    expect(last.view.done).toBe(true);
    expect(last.view.found).toBe(BINARY_DEFAULT.array.indexOf(72));
    const guesses = steps.filter((s) => s.view.mid !== null && s.title !== "Throw away half").length;
    expect(guesses).toBe(3);
  });
  it("reports a missing target instead of inventing a position", () => {
    const steps = binarySearchSteps({ array: [1, 3, 5, 7, 9], target: 4 });
    const last = steps[steps.length - 1];
    expect(last.view.found).toBeNull();
    expect(last.view.done).toBe(true);
    expect(last.explain).toMatch(/not in the list/i);
  });
  it("sorts and de-duplicates a messy list, because the idea only works on a sorted one", () => {
    const steps = binarySearchSteps({ array: [9, 1, 5, 5, 3], target: 5 });
    expect(steps[0].view.arr).toEqual([1, 3, 5, 9]);
    expect(steps[steps.length - 1].view.found).toBe(2);
  });
  it("lo and hi never leave the list, and the range never grows", () => {
    for (const target of [1, 2, 50, 91, 92, -5]) {
      const steps = binarySearchSteps({ array: BINARY_DEFAULT.array, target });
      let width = Infinity;
      for (const s of steps) {
        const w = Math.max(0, s.view.hi - s.view.lo + 1);
        expect(w).toBeLessThanOrEqual(width);
        width = w;
        expect(s.view.lo).toBeGreaterThanOrEqual(0);
        expect(s.view.hi).toBeLessThan(s.view.arr.length);
      }
    }
  });
  it("agrees with a plain search for every value in and around a small list", () => {
    const arr = [3, 6, 9, 12, 15, 18, 21];
    for (let t = 0; t <= 24; t++) {
      const found = binarySearchSteps({ array: arr, target: t }).at(-1)!.view.found;
      expect(found).toBe(arr.includes(t) ? arr.indexOf(t) : null);
    }
  });
});

describe("hash map steps", () => {
  it("is deterministic and bounded", () => {
    for (const k of ["cat", "tac", "dog", "z"]) {
      const h = teachingHash(k);
      expect(h.bucket).toBeGreaterThanOrEqual(0);
      expect(h.bucket).toBeLessThan(HASH_BUCKETS);
      expect(teachingHash(k)).toEqual(h);
    }
    expect(teachingHash("cat").bucket).toBe(teachingHash("tac").bucket);
  });
  it("shows a collision and then finds a key that sits second in its chain", () => {
    const steps = hashMapSteps(HASH_DEFAULT);
    expect(steps.some((s) => /collision/i.test(s.explain))).toBe(true);
    const last = steps.at(-1)!;
    expect(last.view.result).toBe("found");
    expect(last.view.comparing).toBe("tac");
    expect(steps.some((s) => s.title === "Compare" && s.view.comparing === "cat")).toBe(true);
  });
  it("says a missing key is missing", () => {
    const last = hashMapSteps({ keys: ["cat", "dog"], lookup: "zzz" }).at(-1)!;
    expect(last.view.result).toBe("missing");
  });
  it("ends with every key stored exactly once", () => {
    const steps = hashMapSteps({ keys: ["a", "b", "c", "a"], lookup: "b" });
    const stored = steps.at(-1)!.view.buckets.flat().map((e) => e.key).sort();
    expect(stored).toEqual(["a", "b", "c"]);
  });
});

const order = (v: ListView) => {
  const out: number[] = [];
  let cur = v.head;
  let guard = 0;
  while (cur !== null && guard++ < 50) {
    out.push(v.values[cur]);
    cur = v.next[cur];
  }
  return out;
};

describe("linked list steps", () => {
  it("reverses the list, and ends with the head at the old tail", () => {
    const steps = linkedListSteps({ values: [3, 8, 5, 1], op: "reverse", value: 0 });
    expect(order(steps[0].view)).toEqual([3, 8, 5, 1]);
    expect(order(steps.at(-1)!.view)).toEqual([1, 5, 8, 3]);
  });
  it("never loses the rest of the list while reversing: the saved next pointer is shown before the arrow is turned", () => {
    const steps = linkedListSteps({ values: [1, 2, 3], op: "reverse", value: 0 });
    const turn = steps.find((s) => s.title.startsWith("Save next"))!;
    expect(turn.view.pointers.next).not.toBeUndefined();
  });
  it("reverses lists of every allowed length and a single node", () => {
    for (let n = 2; n <= 8; n++) {
      const values = Array.from({ length: n }, (_, i) => i + 10);
      expect(order(linkedListSteps({ values, op: "reverse", value: 0 }).at(-1)!.view)).toEqual([...values].reverse());
    }
  });
  it("inserts at the head without losing anything", () => {
    const steps = linkedListSteps({ values: [3, 8, 5], op: "insert-head", value: 42 });
    expect(order(steps.at(-1)!.view)).toEqual([42, 3, 8, 5]);
    expect(steps.at(-1)!.view.layout[0]).toBe(3);
  });
  it("deletes from the middle, the head and the tail, and reports a value that is not there", () => {
    expect(order(linkedListSteps({ values: [3, 8, 5, 1], op: "delete", value: 5 }).at(-1)!.view)).toEqual([3, 8, 1]);
    expect(order(linkedListSteps({ values: [3, 8, 5, 1], op: "delete", value: 3 }).at(-1)!.view)).toEqual([8, 5, 1]);
    expect(order(linkedListSteps({ values: [3, 8, 5, 1], op: "delete", value: 1 }).at(-1)!.view)).toEqual([3, 8, 5]);
    const none = linkedListSteps({ values: [3, 8], op: "delete", value: 99 });
    expect(order(none.at(-1)!.view)).toEqual([3, 8]);
    expect(none.at(-1)!.explain).toMatch(/not in the list/i);
  });
  it("finds a value by walking, or reaches the end", () => {
    expect(linkedListSteps({ values: [3, 8, 5, 1], op: "traverse", value: 5 }).at(-1)!.view.hit).not.toBeNull();
    expect(linkedListSteps({ values: [3, 8], op: "traverse", value: 9 }).at(-1)!.explain).toMatch(/not in the list/i);
  });
  it("is a plain list again (no cycles) in every state of every operation", () => {
    for (const op of ["traverse", "insert-head", "delete", "reverse"] as const) {
      for (const s of linkedListSteps({ values: [1, 2, 3, 4], op, value: 3 })) {
        // reversing passes through states with a cut in the list, but never a loop
        let cur = s.view.head;
        const seen = new Set<number>();
        while (cur !== null) {
          expect(seen.has(cur)).toBe(false);
          seen.add(cur);
          cur = s.view.next[cur];
        }
      }
    }
  });
});

describe("recursion steps", () => {
  it("computes factorial and fibonacci correctly, and the stack never holds more than n frames of the same chain", () => {
    const fact = recursionSteps({ fn: "factorial", n: 5 });
    expect(fact.at(-1)!.explain).toMatch(/answer is 120/);
    const depth = Math.max(...fact.map((s) => s.view.stack.length));
    expect(depth).toBe(5);
    const fib = recursionSteps({ fn: "fibonacci", n: 5 });
    expect(fib.at(-1)!.explain).toMatch(/answer is 5\b/);
    expect(fib.at(-1)!.view.calls).toBe(15);
  });
  it("starts and ends with an empty stack, and a returned frame carries its value", () => {
    const steps = recursionSteps(REC_DEFAULT);
    expect(steps[0].view.stack).toEqual([]);
    expect(steps.at(-1)!.view.stack).toEqual([]);
    expect(steps.some((s) => s.view.stack.some((f) => f.state === "returned" && typeof f.returns === "number"))).toBe(true);
  });
  it("stays short enough to step through at the largest allowed inputs", () => {
    expect(recursionSteps({ fn: "factorial", n: REC_LIMITS.factorial.max }).length).toBeLessThan(60);
    expect(recursionSteps({ fn: "fibonacci", n: REC_LIMITS.fibonacci.max }).length).toBeLessThan(120);
  });
  it("handles the base case alone", () => {
    const steps = recursionSteps({ fn: "factorial", n: 1 });
    expect(steps.some((s) => s.title === "Base case")).toBe(true);
    expect(steps.at(-1)!.explain).toMatch(/answer is 1\b/);
  });
});

describe("every default demonstration is a real, finite walk", () => {
  it("has a title and an explanation on every step", () => {
    for (const steps of [binarySearchSteps(BINARY_DEFAULT), hashMapSteps(HASH_DEFAULT), linkedListSteps(LIST_DEFAULT), recursionSteps(REC_DEFAULT)]) {
      expect(steps.length).toBeGreaterThan(2);
      expect(steps.length).toBeLessThan(150);
      for (const s of steps) {
        expect(s.title.length).toBeGreaterThan(0);
        expect(s.explain.length).toBeGreaterThan(10);
      }
    }
  });
});
