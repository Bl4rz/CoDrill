// Step-by-step demonstrations as plain data. Each generator runs the real algorithm on a small input and
// records what a learner should see after every step, with the explanation written by us. The picture is
// drawn from this data by React and SVG (components/live/present/*). Nothing here, and nothing drawn from
// it, comes from a model: a model can only choose a demonstration and a few bounded numbers or words.

export interface Step<V> {
  title: string;
  explain: string;
  view: V;
}

// ------------------------------------------------------------------------------------------ binary search

export interface BinaryParams {
  array: number[];
  target: number;
}
export interface BinaryView {
  arr: number[];
  lo: number;
  hi: number;
  mid: number | null;
  target: number;
  found: number | null;
  /** True when the search is over (found, or nothing left to look at) */
  done: boolean;
}

export const BINARY_DEFAULT: BinaryParams = { array: [2, 5, 8, 12, 16, 23, 38, 56, 72, 91], target: 72 };

export function binarySearchSteps(p: BinaryParams): Step<BinaryView>[] {
  // The idea only works on a sorted list, so we sort and drop repeats. Say so, rather than show a broken one.
  const arr = [...new Set(p.array)].sort((a, b) => a - b);
  const { target } = p;
  const steps: Step<BinaryView>[] = [];
  let lo = 0;
  let hi = arr.length - 1;
  const push = (title: string, explain: string, mid: number | null, found: number | null, done: boolean) =>
    steps.push({ title, explain, view: { arr, lo, hi, mid, target, found, done } });

  push(
    "Start",
    `We are looking for ${target} in a sorted list of ${arr.length} numbers. lo and hi mark where it could still be: every position from lo to hi. At the start that is the whole list.`,
    null,
    null,
    false,
  );
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const v = arr[mid];
    if (v === target) {
      push("Found it", `The middle position is (${lo} + ${hi}) // 2 = ${mid}, and it holds ${v}. That is ${target}, so we return position ${mid}.`, mid, mid, true);
      return steps;
    }
    const less = v < target;
    push(
      "Check the middle",
      `The middle position is (${lo} + ${hi}) // 2 = ${mid}, which holds ${v}. ${v} is ${less ? "smaller" : "bigger"} than ${target}.`,
      mid,
      null,
      false,
    );
    if (less) lo = mid + 1;
    else hi = mid - 1;
    const left = hi - lo + 1;
    push(
      "Throw away half",
      less
        ? `The list is sorted, so ${target} cannot be at ${mid} or anywhere to its left. Move lo to ${mid} + 1 = ${lo}. ${left > 0 ? `${left} position${left === 1 ? "" : "s"} left.` : "Nothing is left."}`
        : `The list is sorted, so ${target} cannot be at ${mid} or anywhere to its right. Move hi to ${mid} - 1 = ${hi}. ${left > 0 ? `${left} position${left === 1 ? "" : "s"} left.` : "Nothing is left."}`,
      mid,
      null,
      false,
    );
  }
  push("Not in the list", `lo (${lo}) has gone past hi (${hi}), so there are no positions left to check. ${target} is not in the list, and we return -1.`, null, null, true);
  return steps;
}

// ---------------------------------------------------------------------------------------------- hash map

export const HASH_BUCKETS = 7;
export interface HashParams {
  keys: string[];
  lookup: string;
}
export interface HashView {
  buckets: { key: string; value: number }[][];
  /** The bucket being looked at, if any */
  active: number | null;
  /** The key in hand */
  key: string | null;
  /** The key in the chain that is being compared with */
  comparing: string | null;
  result: "found" | "missing" | null;
}

export const HASH_DEFAULT: HashParams = { keys: ["cat", "dog", "tac", "sun"], lookup: "tac" };

/** A deliberately simple hash for teaching: add up the letter codes, then take the remainder. Real ones mix far better. */
export function teachingHash(key: string): { sum: number; bucket: number; parts: number[] } {
  const parts = [...key].map((c) => c.charCodeAt(0));
  const sum = parts.reduce((a, b) => a + b, 0);
  return { sum, bucket: sum % HASH_BUCKETS, parts };
}

export function hashMapSteps(p: HashParams): Step<HashView>[] {
  const keys = [...new Set(p.keys)];
  const buckets: HashView["buckets"] = Array.from({ length: HASH_BUCKETS }, () => []);
  const snap = (active: number | null, key: string | null, comparing: string | null, result: HashView["result"]): HashView => ({
    buckets: buckets.map((b) => b.map((e) => ({ ...e }))),
    active,
    key,
    comparing,
    result,
  });
  const steps: Step<HashView>[] = [];
  steps.push({
    title: "Start",
    explain: `A hash map is ${HASH_BUCKETS} buckets in a row, empty for now. To store a key it first turns the key into a bucket number. The same key always gives the same number, so it can find it again without searching.`,
    view: snap(null, null, null, null),
  });
  keys.forEach((key, i) => {
    const h = teachingHash(key);
    steps.push({
      title: `Hash "${key}"`,
      explain: `Add the letter codes: ${h.parts.join(" + ")} = ${h.sum}. Then ${h.sum} % ${HASH_BUCKETS} = ${h.bucket}. So "${key}" belongs in bucket ${h.bucket}. (This hash is simplified for teaching.)`,
      view: snap(h.bucket, key, null, null),
    });
    const already = buckets[h.bucket].map((e) => `"${e.key}"`);
    buckets[h.bucket].push({ key, value: i });
    steps.push({
      title: `Store "${key}"`,
      explain: already.length
        ? `Bucket ${h.bucket} already holds ${already.join(" and ")}. Two keys in one bucket is called a collision. The map keeps them together in a short chain, and stores "${key}" → ${i} at the end of it.`
        : `Bucket ${h.bucket} is empty, so "${key}" → ${i} goes straight in.`,
      view: snap(h.bucket, key, null, null),
    });
  });
  const look = p.lookup;
  const h = teachingHash(look);
  steps.push({
    title: `Look up "${look}"`,
    explain: `To find "${look}" we do not scan every bucket. We hash it again: ${h.parts.join(" + ")} = ${h.sum}, and ${h.sum} % ${HASH_BUCKETS} = ${h.bucket}. Go straight to bucket ${h.bucket}.`,
    view: snap(h.bucket, look, null, null),
  });
  const chain = buckets[h.bucket];
  if (chain.length === 0) {
    steps.push({ title: "Not found", explain: `Bucket ${h.bucket} is empty, so "${look}" was never stored. A missing key is detected just as fast.`, view: snap(h.bucket, look, null, "missing") });
    return steps;
  }
  for (const e of chain) {
    const same = e.key === look;
    steps.push({
      title: same ? "Found it" : "Compare",
      explain: same
        ? `"${e.key}" is the key we wanted, so we return its value, ${e.value}. We only looked inside one bucket.`
        : `Compare "${look}" with "${e.key}". Different keys, so check the next one in the chain.`,
      view: snap(h.bucket, look, e.key, same ? "found" : null),
    });
    if (same) return steps;
  }
  steps.push({ title: "Not found", explain: `We reached the end of the chain in bucket ${h.bucket} without a match, so "${look}" is not in the map.`, view: snap(h.bucket, look, null, "missing") });
  return steps;
}

// ---------------------------------------------------------------------------------------------- linked list

export const LIST_OPS = ["traverse", "insert-head", "delete", "reverse"] as const;
export type ListOp = (typeof LIST_OPS)[number];
export interface ListParams {
  values: number[];
  op: ListOp;
  /** The value to find, insert or delete. Ignored for reverse. */
  value: number;
}
export interface ListView {
  /** Left to right, as drawn */
  layout: number[];
  values: Record<number, number>;
  /** next pointer of each node (by node id), or null */
  next: Record<number, number | null>;
  head: number | null;
  /** Named pointers pointing at nodes (by node id), or at nothing */
  pointers: { cur?: number | null; prev?: number | null; next?: number | null; node?: number | null };
  /** A node that is out of the list */
  detached: number[];
  /** A node that has just been found */
  hit: number | null;
}

export const LIST_DEFAULT: ListParams = { values: [3, 8, 5, 1], op: "reverse", value: 5 };

export function linkedListSteps(p: ListParams): Step<ListView>[] {
  const ids = p.values.map((_, i) => i);
  const values: Record<number, number> = Object.fromEntries(p.values.map((v, i) => [i, v]));
  const next: Record<number, number | null> = Object.fromEntries(ids.map((i) => [i, i + 1 < ids.length ? i + 1 : null]));
  let head = (ids.length ? ids[0] : null) as number | null;
  let layout = [...ids];
  let detached: number[] = [];
  const steps: Step<ListView>[] = [];
  const snap = (pointers: ListView["pointers"], hit: number | null = null): ListView => ({ layout: [...layout], values: { ...values }, next: { ...next }, head, pointers: { ...pointers }, detached: [...detached], hit });
  const val = (id: number | null) => (id === null ? "None" : String(values[id]));

  if (p.op === "traverse") {
    steps.push({ title: "Start", explain: `We want to know whether ${p.value} is in the list. A linked list has no positions to jump to. We can only start at head and follow the arrows.`, view: snap({ cur: head }) });
    let cur: number | null = head;
    while (cur !== null) {
      if (values[cur] === p.value) {
        steps.push({ title: "Found it", explain: `cur holds ${values[cur]}, which is ${p.value}. Found, after looking at ${layout.indexOf(cur) + 1} node${layout.indexOf(cur) === 0 ? "" : "s"}.`, view: snap({ cur }, cur) });
        return steps;
      }
      steps.push({ title: "Check this node", explain: `cur holds ${values[cur]}, not ${p.value}. Follow its next pointer to ${next[cur] === null ? "None, the end of the list" : `the node holding ${val(next[cur])}`}.`, view: snap({ cur }) });
      cur = next[cur];
    }
    steps.push({ title: "End of the list", explain: `cur is None, so we have been through every node and ${p.value} is not in the list. In the worst case we look at all of them: that is O(n).`, view: snap({ cur: null }) });
    return steps;
  }

  if (p.op === "insert-head") {
    const id = ids.length;
    steps.push({ title: "Start", explain: `We want to add ${p.value} at the front. This is fast: no other node has to move.`, view: snap({ node: null }) });
    values[id] = p.value;
    next[id] = null;
    detached = [id];
    layout = [id, ...layout];
    steps.push({ title: "Make a node", explain: `Create a new node holding ${p.value}. It is not in the list yet: nothing points to it.`, view: snap({ node: id }) });
    next[id] = head;
    steps.push({ title: "Point it at the old head", explain: `Set the new node's next to the current head, the node holding ${val(head)}. Now the new node leads into the whole old list.`, view: snap({ node: id }) });
    head = id;
    detached = [];
    steps.push({ title: "Move head", explain: `Set head to the new node. The list now starts with ${p.value}. The order matters: if we moved head first, we would lose the rest of the list.`, view: snap({ node: id }, id) });
    return steps;
  }

  if (p.op === "delete") {
    steps.push({ title: "Start", explain: `We want to remove ${p.value}. We need the node before it, because that node's next pointer is what has to change.`, view: snap({ cur: head, prev: null }) });
    let prev: number | null = null;
    let cur: number | null = head;
    while (cur !== null && values[cur] !== p.value) {
      steps.push({ title: "Keep looking", explain: `cur holds ${values[cur]}, not ${p.value}. Move prev to cur, and cur to the next node.`, view: snap({ cur, prev }) });
      prev = cur;
      cur = next[cur];
    }
    if (cur === null) {
      steps.push({ title: "Not in the list", explain: `We reached the end, so ${p.value} is not in the list and there is nothing to remove.`, view: snap({ cur: null, prev }) });
      return steps;
    }
    steps.push({ title: "Found it", explain: `cur holds ${p.value}. prev is ${prev === null ? "None, so this is the head" : `the node holding ${val(prev)}`}.`, view: snap({ cur, prev }, cur) });
    const after: number | null = next[cur];
    if (prev === null) {
      head = after;
      steps.push({ title: "Skip over it", explain: `It is the head, so set head to its next node (${val(after)}).`, view: snap({ cur, prev }, cur) });
    } else {
      next[prev] = after;
      steps.push({ title: "Skip over it", explain: `Set prev.next to cur.next, the node holding ${val(after)}. The arrow now jumps over the node we wanted to remove.`, view: snap({ cur, prev }, cur) });
    }
    detached = [cur];
    steps.push({ title: "Removed", explain: `Nothing points at the node holding ${p.value} any more, so it is out of the list. Removing was one pointer change. Finding it was the slow part.`, view: snap({ prev }) });
    return steps;
  }

  // reverse
  steps.push({ title: "Start", explain: `To reverse the list we turn every arrow around. We need three pointers: prev (the node behind), cur (the node we are working on) and next (where to go after, so we do not lose the rest).`, view: snap({ prev: null, cur: head, next: null }) });
  let prev: number | null = null;
  let cur: number | null = head;
  while (cur !== null) {
    const after: number | null = next[cur];
    next[cur] = prev;
    steps.push({
      title: "Save next, turn the arrow",
      explain: `Save cur.next (${val(after)}) in next first, because we are about to overwrite it. Then set cur.next to prev (${val(prev)}): the arrow from ${values[cur]} now points backwards.`,
      view: snap({ prev, cur, next: after }),
    });
    prev = cur;
    cur = after;
    steps.push({
      title: "Move forward",
      explain: `Move prev to the node holding ${values[prev]}, and cur to ${cur === null ? "None" : `the node holding ${values[cur]}`}. ${cur === null ? "We have been through every node." : "Repeat."}`,
      view: snap({ prev, cur, next: null }),
    });
  }
  head = prev;
  steps.push({ title: "Done", explain: `cur is None, so every arrow has been turned. prev is the old last node, which is the new head. Set head to prev and return it. One pass, so O(n), and no extra memory beyond three pointers.`, view: snap({ prev, cur: null }, head) });
  return steps;
}

// ---------------------------------------------------------------------------------------------- recursion

export const REC_FUNCTIONS = ["factorial", "fibonacci"] as const;
export type RecFn = (typeof REC_FUNCTIONS)[number];
export interface RecParams {
  fn: RecFn;
  n: number;
}
export const REC_LIMITS: Record<RecFn, { min: number; max: number }> = {
  factorial: { min: 1, max: 6 },
  fibonacci: { min: 1, max: 5 },
};
export const REC_CODE: Record<RecFn, string[]> = {
  factorial: ["def fact(n):", "    if n <= 1:", "        return 1", "    return n * fact(n - 1)"],
  fibonacci: ["def fib(n):", "    if n <= 1:", "        return n", "    return fib(n - 1) + fib(n - 2)"],
};
export interface Frame {
  label: string;
  state: "running" | "waiting" | "returned";
  returns?: number;
}
export interface RecView {
  fn: RecFn;
  /** Bottom of the stack first */
  stack: Frame[];
  calls: number;
  /** The line of code being run, as an index into REC_CODE */
  line: number;
}

export const REC_DEFAULT: RecParams = { fn: "factorial", n: 4 };

export function recursionSteps(p: RecParams): Step<RecView>[] {
  const name = p.fn === "factorial" ? "fact" : "fib";
  const stack: Frame[] = [];
  let calls = 0;
  const steps: Step<RecView>[] = [];
  const snap = (line: number): RecView => ({ fn: p.fn, stack: stack.map((f) => ({ ...f })), calls, line });
  const say = (title: string, explain: string, line: number) => steps.push({ title, explain, view: snap(line) });

  const run = (n: number): number => {
    calls += 1;
    stack.push({ label: `${name}(${n})`, state: "running" });
    say(`Call ${name}(${n})`, `${name}(${n}) is called. It gets its own frame on top of the call stack, with its own copy of n = ${n}.`, 0);
    if (n <= 1) {
      const r = p.fn === "factorial" ? 1 : n;
      say("Base case", `n is ${n}, which is 1 or less. This is the base case: the answer is known without calling anything, so recursion stops here.`, 1);
      stack[stack.length - 1] = { ...stack[stack.length - 1], state: "returned", returns: r };
      say(`${name}(${n}) returns ${r}`, `${name}(${n}) returns ${r}. Its frame is about to be removed, and the caller continues from where it paused.`, 2);
      stack.pop();
      return r;
    }
    say("Not the base case", `n is ${n}, so we cannot answer directly. ${p.fn === "factorial" ? `We need ${name}(${n - 1}) first.` : `We need ${name}(${n - 1}) and ${name}(${n - 2}).`} This frame waits.`, 3);
    stack[stack.length - 1].state = "waiting";
    let result: number;
    if (p.fn === "factorial") {
      const sub = run(n - 1);
      stack[stack.length - 1].state = "running";
      result = n * sub;
      say(`Back in ${name}(${n})`, `${name}(${n - 1}) came back with ${sub}. Now ${name}(${n}) can finish: ${n} * ${sub} = ${result}.`, 3);
    } else {
      const a = run(n - 1);
      stack[stack.length - 1].state = "running";
      say(`Back in ${name}(${n})`, `${name}(${n - 1}) returned ${a}. We still need ${name}(${n - 2}), so the frame waits again.`, 3);
      stack[stack.length - 1].state = "waiting";
      const b = run(n - 2);
      stack[stack.length - 1].state = "running";
      result = a + b;
      say(`Back in ${name}(${n})`, `${name}(${n - 2}) returned ${b}. Now ${a} + ${b} = ${result}.`, 3);
    }
    stack[stack.length - 1] = { ...stack[stack.length - 1], state: "returned", returns: result };
    say(`${name}(${n}) returns ${result}`, `${name}(${n}) returns ${result} and its frame is removed.`, 3);
    stack.pop();
    return result;
  };

  steps.push({
    title: "Start",
    explain: `Recursion means a function solves a problem by calling itself on a smaller one. Every call gets a frame on the call stack. We will run ${name}(${p.n}) and watch the stack grow and shrink.`,
    view: snap(-1),
  });
  const answer = run(p.n);
  steps.push({
    title: "Done",
    explain:
      p.fn === "fibonacci"
        ? `The answer is ${answer}, and it took ${calls} calls. Many of them repeated work (fib(2) is computed more than once). That is why plain recursive Fibonacci gets slow, and why remembering results helps.`
        : `The answer is ${answer}, and it took ${calls} calls, one per level. The stack never held more than ${p.n} frames. Without a base case it would never stop, and the stack would overflow.`,
    view: snap(-1),
  });
  return steps;
}

// ---------------------------------------------------------------------------------------------------- sorting

export const SORT_ALGOS = ["bubble", "insertion", "merge", "quick"] as const;
export type SortAlgo = (typeof SORT_ALGOS)[number];
/** Few enough items that a run is a few dozen steps, not a few hundred. */
export const SORT_LIMITS = { min: 3, max: 10 } as const;

export interface SortParams {
  algo: SortAlgo;
  array: number[];
}
export interface SortView {
  algo: SortAlgo;
  arr: number[];
  /** Positions being compared this step */
  compare: number[];
  /** Positions that were just swapped or written */
  moved: number[];
  /** Positions that are in order: final places for bubble and quick, the sorted front part for insertion, merged ranges for merge */
  inOrder: number[];
  /** Quick sort: where the pivot is */
  pivot: number | null;
  /** Quick sort: small values have been gathered before this position */
  boundary: number | null;
  /** Merge sort: the range being split or merged */
  range: [number, number] | null;
  /** Merge sort: the two sorted halves being merged, and how far into each we are */
  halves: { left: number[]; right: number[]; li: number; ri: number } | null;
  comparisons: number;
  moves: number;
  done: boolean;
}

export const SORT_DEFAULT: SortParams = { algo: "bubble", array: [5, 2, 9, 1, 7, 3] };

export const SORT_NAME: Record<SortAlgo, string> = { bubble: "Bubble sort", insertion: "Insertion sort", merge: "Merge sort", quick: "Quick sort" };

const SORT_COST: Record<SortAlgo, string> = {
  bubble: "Bubble sort does about n squared comparisons, so it is O(n²). It is fine to learn from and too slow for big lists. With an early exit it takes only one pass on a list that is already in order.",
  insertion: "Insertion sort is O(n²) on a jumbled list, but close to O(n) when the list is nearly in order, because each item only slides a short way. That is why real libraries use it for small or nearly sorted pieces.",
  merge: "Merge sort splits the list about log n times and merges n items at each level, so it is O(n log n) every time, in the best and worst case. The price is O(n) extra space for the merged copies.",
  quick: "Quick sort is O(n log n) on average, and O(n²) in the worst case, for example when the pivot is always the smallest or largest value (this version, which picks the last item, does that on a list already in order). It sorts in place, so it needs almost no extra space.",
};

export function sortSteps(p: SortParams): Step<SortView>[] {
  const a = [...p.array];
  const n = a.length;
  const steps: Step<SortView>[] = [];
  const inOrder = new Set<number>();
  let comparisons = 0;
  let moves = 0;

  const push = (
    title: string,
    explain: string,
    o: { compare?: number[]; moved?: number[]; pivot?: number | null; boundary?: number | null; range?: [number, number] | null; halves?: SortView["halves"]; done?: boolean } = {},
  ) =>
    steps.push({
      title,
      explain,
      view: {
        algo: p.algo,
        arr: [...a],
        compare: o.compare ?? [],
        moved: o.moved ?? [],
        inOrder: [...inOrder].sort((x, y) => x - y),
        pivot: o.pivot ?? null,
        boundary: o.boundary ?? null,
        range: o.range ?? null,
        halves: o.halves ?? null,
        comparisons,
        moves,
        done: o.done ?? false,
      },
    });
  const swap = (i: number, j: number) => {
    [a[i], a[j]] = [a[j], a[i]];
    moves++;
  };

  push(
    "Start",
    p.algo === "bubble"
      ? `${n} numbers in a jumbled order. Bubble sort walks along the list comparing neighbours and swapping any pair that is the wrong way round. After each pass the biggest remaining value has "bubbled" to the end.`
      : p.algo === "insertion"
        ? `${n} numbers in a jumbled order. Insertion sort works like sorting playing cards in your hand: keep a sorted part at the front, take the next item, and slide it left until it fits. (Code usually shifts the bigger items right instead of swapping; it does the same job with fewer writes.)`
        : p.algo === "merge"
          ? `${n} numbers in a jumbled order. Merge sort cuts the list in half again and again until every piece is a single item (which is trivially in order), then merges pieces back together, always taking the smaller front item.`
          : `${n} numbers in a jumbled order. Quick sort picks one value, the pivot, and rearranges the list so smaller values are on its left and bigger ones on its right. That puts the pivot in its final place. Then it does the same to each side.`,
  );

  if (p.algo === "bubble") {
    for (let end = n - 1; end >= 1; end--) {
      let swapped = false;
      for (let i = 0; i < end; i++) {
        comparisons++;
        const bigger = a[i] > a[i + 1];
        push("Compare neighbours", `Compare ${a[i]} and ${a[i + 1]}. ${bigger ? `${a[i]} is bigger, so they are in the wrong order.` : `${a[i]} is not bigger, so they are already in order. Leave them.`}`, { compare: [i, i + 1] });
        if (bigger) {
          const [x, y] = [a[i], a[i + 1]];
          swap(i, i + 1);
          swapped = true;
          push("Swap", `Swap them: ${x} and ${y} trade places.`, { moved: [i, i + 1] });
        }
      }
      inOrder.add(end);
      if (!swapped) {
        for (let k = 0; k < end; k++) inOrder.add(k);
        push("No swaps this pass", `A whole pass with no swaps means every neighbour pair is in order, so the list is sorted. Stopping early saves the remaining passes.`);
        break;
      }
      push("Pass finished", `${a[end]} has bubbled to position ${end}. It is the biggest of what was left, so it is in its final place.`);
    }
    for (let k = 0; k < n; k++) inOrder.add(k);
  }

  if (p.algo === "insertion") {
    inOrder.add(0);
    push("The sorted part", `A single item is always in order, so position 0 starts as the sorted part.`);
    for (let i = 1; i < n; i++) {
      push("Take the next item", `Take ${a[i]} at position ${i}. Positions 0 to ${i - 1} are in order. Slide ${a[i]} left until it fits.`, { compare: [i] });
      let j = i;
      while (j > 0) {
        comparisons++;
        const bigger = a[j - 1] > a[j];
        push("Compare with the left neighbour", `Compare ${a[j - 1]} and ${a[j]}. ${bigger ? `${a[j - 1]} is bigger, so ${a[j]} has to go further left.` : `${a[j - 1]} is not bigger, so ${a[j]} is in the right place.`}`, { compare: [j - 1, j] });
        if (!bigger) break;
        const [x, y] = [a[j - 1], a[j]];
        swap(j - 1, j);
        push("Slide left", `Swap: ${y} moves in front of ${x}.`, { moved: [j - 1, j] });
        j--;
      }
      inOrder.add(i);
      push("Sorted part grows", `Positions 0 to ${i} are now in order.`);
    }
  }

  if (p.algo === "merge") {
    const sort = (lo: number, hi: number) => {
      if (lo >= hi) return;
      const mid = Math.floor((lo + hi) / 2);
      push("Split", `Split positions ${lo} to ${hi} into ${lo} to ${mid} and ${mid + 1} to ${hi}.`, { range: [lo, hi] });
      sort(lo, mid);
      sort(mid + 1, hi);
      const left = a.slice(lo, mid + 1);
      const right = a.slice(mid + 1, hi + 1);
      let li = 0;
      let ri = 0;
      push("Merge two sorted halves", `Both halves of positions ${lo} to ${hi} are now sorted: [${left.join(", ")}] and [${right.join(", ")}]. Merge them by repeatedly taking the smaller front item.`, { range: [lo, hi], halves: { left, right, li, ri } });
      for (let k = lo; k <= hi; k++) {
        if (li < left.length && ri < right.length) {
          comparisons++;
          const l = left[li];
          const r = right[ri];
          const takeLeft = l <= r;
          a[k] = takeLeft ? l : r;
          moves++;
          if (takeLeft) li++;
          else ri++;
          push(
            "Take the smaller",
            `Compare ${l} (left) with ${r} (right). ${takeLeft ? `${l} is smaller or equal, so we take the left one` : `${r} is smaller, so we take the right one`} and write it at position ${k}.`,
            { range: [lo, hi], moved: [k], halves: { left, right, li, ri } },
          );
        } else {
          const takeLeft = li < left.length;
          const v = takeLeft ? left[li] : right[ri];
          a[k] = v;
          moves++;
          if (takeLeft) li++;
          else ri++;
          push("Copy the rest", `One half is used up, so the remaining ${v} from the ${takeLeft ? "left" : "right"} half goes straight to position ${k}.`, { range: [lo, hi], moved: [k], halves: { left, right, li, ri } });
        }
      }
      for (let k = lo; k <= hi; k++) inOrder.add(k);
      push("Merged", `Positions ${lo} to ${hi} are now in order: [${a.slice(lo, hi + 1).join(", ")}].`, { range: [lo, hi] });
    };
    sort(0, n - 1);
  }

  if (p.algo === "quick") {
    const sort = (lo: number, hi: number) => {
      if (lo > hi) return;
      if (lo === hi) {
        inOrder.add(lo);
        push("One item", `Only ${a[lo]} is left in this piece, so it is in its place.`, { range: [lo, hi] });
        return;
      }
      const pivot = a[hi];
      push("Choose the pivot", `Work on positions ${lo} to ${hi}. Take the last item, ${pivot}, as the pivot. We will gather everything smaller than it at the front of this piece.`, { range: [lo, hi], pivot: hi, boundary: lo });
      let b = lo;
      for (let j = lo; j < hi; j++) {
        comparisons++;
        const small = a[j] < pivot;
        push("Compare with the pivot", `Is ${a[j]} smaller than the pivot ${pivot}? ${small ? "Yes, so it belongs in the small part." : "No, so it stays in the big part."}`, { range: [lo, hi], pivot: hi, boundary: b, compare: [j] });
        if (small) {
          if (b !== j) {
            const [x, y] = [a[b], a[j]];
            swap(b, j);
            push("Move it into the small part", `Swap ${x} and ${y} so ${y} joins the small part.`, { range: [lo, hi], pivot: hi, boundary: b, moved: [b, j] });
          }
          b++;
        }
      }
      if (b !== hi) swap(b, hi);
      inOrder.add(b);
      push("Place the pivot", `Everything before position ${b} is smaller than ${pivot} and everything after it is not, so swap the pivot into position ${b}. It is now in its final place.`, { range: [lo, hi], pivot: b, moved: b === hi ? [] : [b, hi] });
      sort(lo, b - 1);
      sort(b + 1, hi);
    };
    sort(0, n - 1);
  }

  push(
    "Done",
    `Sorted: [${a.join(", ")}]. That took ${comparisons} comparison${comparisons === 1 ? "" : "s"} and ${moves} ${p.algo === "merge" ? "write" : "swap"}${moves === 1 ? "" : "s"}. ${SORT_COST[p.algo]}`,
    { done: true },
  );
  return steps;
}

// ------------------------------------------------------------------------------------------ stacks and queues

export const SQ_STRUCTURES = ["stack", "queue", "brackets"] as const;
export type SQStructure = (typeof SQ_STRUCTURES)[number];

export interface SQParams {
  structure: SQStructure;
  values: number[];
}
export interface LinearView {
  structure: "stack" | "queue";
  /** A stack: bottom first, top last. A queue: front first, back last. */
  items: number[];
  /** The position of the item being added or looked at */
  hot: number | null;
  /** The item that just left */
  out: number | null;
}
export const SQ_DEFAULT: SQParams = { structure: "stack", values: [4, 8, 15, 16] };

export function stackQueueSteps(p: { structure: "stack" | "queue"; values: number[] }): Step<LinearView>[] {
  const stack = p.structure === "stack";
  const items: number[] = [];
  const snap = (hot: number | null, out: number | null): LinearView => ({ structure: p.structure, items: [...items], hot, out });
  const steps: Step<LinearView>[] = [];
  steps.push({
    title: "Start",
    explain: stack
      ? "A stack is like a pile of plates: you add to the top and take from the top, so the last one in is the first one out (LIFO). It starts empty."
      : "A queue is like a line at a shop: people join at the back and are served from the front, so the first one in is the first one out (FIFO). It starts empty.",
    view: snap(null, null),
  });
  for (const v of p.values) {
    items.push(v);
    steps.push({
      title: stack ? `Push ${v}` : `Enqueue ${v}`,
      explain: stack
        ? `push(${v}) puts ${v} on top. The stack now holds ${items.length} item${items.length === 1 ? "" : "s"}, with ${v} on top.`
        : `enqueue(${v}) adds ${v} at the back. The queue now holds ${items.length} item${items.length === 1 ? "" : "s"}, with ${items[0]} at the front.`,
      view: snap(items.length - 1, null),
    });
  }
  const at = stack ? items.length - 1 : 0;
  steps.push({
    title: stack ? "Peek at the top" : "Peek at the front",
    explain: `peek() just looks at ${items[at]}, the ${stack ? "top" : "front"} item, and changes nothing. It is the next one that would come out.`,
    view: snap(at, null),
  });
  const takes = Math.min(2, items.length);
  for (let k = 0; k < takes; k++) {
    const out = stack ? items.pop()! : items.shift()!;
    steps.push({
      title: stack ? `Pop ${out}` : `Dequeue ${out}`,
      explain: stack
        ? `pop() takes ${out} off the top. It was added last, and it leaves first. ${items.length ? `${items[items.length - 1]} is the new top.` : "The stack is empty."}`
        : `dequeue() takes ${out} from the front. It was added first, and it leaves first. ${items.length ? `${items[0]} is the new front.` : "The queue is empty."}`,
      view: snap(null, out),
    });
  }
  steps.push({
    title: "Done",
    explain: stack
      ? `Items came out in the reverse of the order they went in: that is last-in, first-out. Push, pop and peek each take O(1) time. A Python list works as a stack with append() and pop(). Popping an empty stack is an error, so check first.`
      : `Items came out in the same order they went in: that is first-in, first-out. Enqueue and dequeue should each take O(1) time. In Python use collections.deque with append() and popleft(): list.pop(0) is O(n) because every other item has to shift.`,
    view: snap(null, null),
  });
  return steps;
}

export const BRACKET_SAMPLES = ["([]{})", "([)]", "(()", "())"] as const;
export const BRACKET_LABEL: Record<(typeof BRACKET_SAMPLES)[number], string> = {
  "([]{})": "([]{}) (balanced)",
  "([)]": "([)] (wrong order)",
  "(()": "(() (one left open)",
  "())": "()) (one closed too many)",
};
const PAIRS: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

export interface BracketView {
  text: string;
  /** The character being looked at */
  pos: number | null;
  stack: string[];
  result: "balanced" | "unbalanced" | null;
}

/** The classic stack problem: is every bracket closed by the right kind, in the right order? */
export function bracketSteps(text: string): Step<BracketView>[] {
  const stack: string[] = [];
  const steps: Step<BracketView>[] = [];
  const snap = (pos: number | null, result: BracketView["result"]): BracketView => ({ text, pos, stack: [...stack], result });
  steps.push({
    title: "Start",
    explain: `Check that every bracket in "${text}" is closed by the matching kind, in the right order. Idea: put each opening bracket on a stack. A closing bracket must match the one on top, which is the most recently opened.`,
    view: snap(null, null),
  });
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (!(c in PAIRS)) {
      stack.push(c);
      steps.push({ title: `Open ${c}`, explain: `${c} opens something. Push it. It must be closed before anything opened earlier.`, view: snap(i, null) });
      continue;
    }
    if (stack.length === 0) {
      steps.push({ title: "Nothing to close", explain: `${c} closes something, but the stack is empty: nothing is open. The brackets are not balanced.`, view: snap(i, "unbalanced") });
      return steps;
    }
    const top = stack[stack.length - 1];
    if (top !== PAIRS[c]) {
      steps.push({ title: "Mismatch", explain: `${c} needs ${PAIRS[c]} on top, but the top is ${top}. Something was closed in the wrong order. The brackets are not balanced.`, view: snap(i, "unbalanced") });
      return steps;
    }
    stack.pop();
    steps.push({ title: `Close ${c}`, explain: `${c} matches the ${top} on top. Pop it: that pair is finished.`, view: snap(i, null) });
  }
  const ok = stack.length === 0;
  steps.push({
    title: ok ? "Balanced" : "Left open",
    explain: ok ? `We read every character and the stack is empty, so every bracket was closed correctly. The brackets are balanced.` : `We read every character, but ${stack.length} bracket${stack.length === 1 ? " is" : "s are"} still on the stack, never closed. The brackets are not balanced.`,
    view: snap(null, ok ? "balanced" : "unbalanced"),
  });
  return steps;
}
