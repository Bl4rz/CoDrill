// Annotated code examples, written by hand. The interviewer can show one by id and nothing else: it cannot write
// the code, or the notes. An example that is the solution to one of the interview problems says so in `solves`, and
// is never offered during that problem.
import type { Difficulty, TopicId } from "./resources";

export interface CodeNote {
  /** Zero-based first and last line this note is about */
  lines: [number, number];
  text: string;
}
export interface CodeExample {
  id: string;
  title: string;
  topic: TopicId;
  difficulty: Difficulty;
  language: "python";
  description: string;
  code: string[];
  notes: CodeNote[];
  /** Problem ids this example gives away */
  solves: string[];
}

export const CODE_EXAMPLES: readonly CodeExample[] = [
  {
    id: "binary-search-python",
    title: "Binary search in Python",
    topic: "binary-search",
    difficulty: "beginner",
    language: "python",
    description: "The standard loop, one idea per line.",
    code: [
      "def binary_search(nums, target):",
      "    lo, hi = 0, len(nums) - 1",
      "    while lo <= hi:",
      "        mid = (lo + hi) // 2",
      "        if nums[mid] == target:",
      "            return mid",
      "        if nums[mid] < target:",
      "            lo = mid + 1",
      "        else:",
      "            hi = mid - 1",
      "    return -1",
    ],
    notes: [
      { lines: [0, 0], text: "nums must already be sorted. The whole method depends on it." },
      { lines: [1, 1], text: "lo and hi are the first and last positions where the target could still be. We start with the whole list." },
      { lines: [2, 2], text: "Keep going while at least one position is left. When lo passes hi, nothing is left." },
      { lines: [3, 3], text: "Look at the middle. Use // so the result is a whole number." },
      { lines: [4, 5], text: "Lucky guess: the middle is the target. Return its position." },
      { lines: [6, 7], text: "The middle is too small, so the target cannot be at mid or to its left. Move lo past mid." },
      { lines: [8, 9], text: "The middle is too big, so the target cannot be at mid or to its right. Move hi before mid." },
      { lines: [10, 10], text: "The loop ended without a match, so the target is not in the list. Each pass halves the range, so it takes about log2(n) passes: O(log n)." },
    ],
    solves: [],
  },
  {
    id: "two-sum-hash-map",
    title: "Remembering numbers in a dictionary",
    topic: "hash-maps",
    difficulty: "beginner",
    language: "python",
    description: "Find two numbers that add to a target in one pass.",
    code: [
      "def two_sum(nums, target):",
      "    seen = {}",
      "    for i, n in enumerate(nums):",
      "        need = target - n",
      "        if need in seen:",
      "            return [seen[need], i]",
      "        seen[n] = i",
    ],
    notes: [
      { lines: [1, 1], text: "seen maps a number to the position where we saw it. Looking up a key in a dictionary takes constant time on average." },
      { lines: [2, 3], text: "For each number, work out which partner would finish the pair." },
      { lines: [4, 5], text: "If the partner is already in seen, we have the pair." },
      { lines: [6, 6], text: "Otherwise remember this number for later. We store it after the check so a number is never paired with itself." },
    ],
    solves: ["algo-two-sum"],
  },
  {
    id: "reverse-linked-list",
    title: "Reversing a linked list",
    topic: "linked-lists",
    difficulty: "intermediate",
    language: "python",
    description: "Turn every arrow around with three pointers.",
    code: [
      "def reverse(head):",
      "    prev = None",
      "    cur = head",
      "    while cur:",
      "        nxt = cur.next",
      "        cur.next = prev",
      "        prev = cur",
      "        cur = nxt",
      "    return prev",
    ],
    notes: [
      { lines: [1, 2], text: "prev is the node behind us (nothing yet). cur is the node we are working on." },
      { lines: [3, 3], text: "Stop when cur runs off the end." },
      { lines: [4, 4], text: "Save the next node before we change cur.next, or we would lose the rest of the list." },
      { lines: [5, 5], text: "Turn the arrow around: cur now points back at prev." },
      { lines: [6, 7], text: "Step forward: prev becomes cur, and cur becomes the saved next node." },
      { lines: [8, 8], text: "When cur is None, prev is the old last node. It is the new head." },
    ],
    solves: [],
  },
  {
    id: "factorial-recursion",
    title: "A recursive function, annotated",
    topic: "recursion",
    difficulty: "beginner",
    language: "python",
    description: "Base case, smaller problem, combine.",
    code: ["def fact(n):", "    if n <= 1:", "        return 1", "    return n * fact(n - 1)"],
    notes: [
      { lines: [1, 2], text: "The base case: a small input we can answer without recursing. Without it the function never stops." },
      { lines: [3, 3], text: "The recursive case: solve a smaller problem (n - 1), then use its answer. Each call must move closer to the base case." },
    ],
    solves: [],
  },
];

export const CODE_EXAMPLE_IDS = CODE_EXAMPLES.map((e) => e.id);
export const getCodeExample = (id: string): CodeExample | undefined => CODE_EXAMPLES.find((e) => e.id === id);
