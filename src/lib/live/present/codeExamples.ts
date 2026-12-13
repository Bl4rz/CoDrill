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
  {
    id: "insertion-sort-python",
    title: "Insertion sort in Python",
    topic: "sorting",
    difficulty: "beginner",
    language: "python",
    description: "Keep the front sorted, and slide each new item into place.",
    code: [
      "def insertion_sort(nums):",
      "    for i in range(1, len(nums)):",
      "        key = nums[i]",
      "        j = i - 1",
      "        while j >= 0 and nums[j] > key:",
      "            nums[j + 1] = nums[j]",
      "            j -= 1",
      "        nums[j + 1] = key",
      "    return nums",
    ],
    notes: [
      { lines: [1, 3], text: "Positions 0 to i - 1 are already in order. Take the next item, key, and remember where its left neighbour is (j)." },
      { lines: [4, 6], text: "While the item on the left is bigger than key, shift it one place to the right. That opens a gap, and j walks left." },
      { lines: [7, 7], text: "The gap is in the right spot, so drop key into it. The sorted front part is one longer." },
      { lines: [8, 8], text: "The list is sorted in place. Worst case (a reversed list) every item slides all the way: O(n squared). On a list already in order the while loop never runs, so it is O(n)." },
    ],
    solves: [],
  },
  {
    id: "merge-sort-python",
    title: "Merge sort in Python",
    topic: "sorting",
    difficulty: "intermediate",
    language: "python",
    description: "Split in half, sort each half, then merge.",
    code: [
      "def merge_sort(nums):",
      "    if len(nums) <= 1:",
      "        return nums",
      "    mid = len(nums) // 2",
      "    left = merge_sort(nums[:mid])",
      "    right = merge_sort(nums[mid:])",
      "    return merge(left, right)",
      "",
      "def merge(left, right):",
      "    out = []",
      "    i = j = 0",
      "    while i < len(left) and j < len(right):",
      "        if left[i] <= right[j]:",
      "            out.append(left[i])",
      "            i += 1",
      "        else:",
      "            out.append(right[j])",
      "            j += 1",
      "    return out + left[i:] + right[j:]",
    ],
    notes: [
      { lines: [1, 2], text: "The base case: a list of 0 or 1 items is already sorted, so stop splitting." },
      { lines: [3, 5], text: "Cut the list in half and sort each half by calling the same function. This is recursion." },
      { lines: [6, 6], text: "Both halves are sorted now. Merge them into one sorted list." },
      { lines: [9, 10], text: "out collects the result. i and j point at the front item of left and right." },
      { lines: [11, 14], text: "Compare the two front items and take the smaller. Using <= takes the left one on a tie, which keeps equal items in their original order (a stable sort)." },
      { lines: [15, 17], text: "Otherwise the right front item is smaller, so take that." },
      { lines: [18, 18], text: "One half ran out. Whatever is left of the other is already sorted, so add it on the end. Each level of merging touches n items and there are about log2(n) levels: O(n log n), with O(n) extra space." },
    ],
    solves: [],
  },
  {
    id: "balanced-brackets-stack",
    title: "Checking brackets with a stack",
    topic: "stacks-queues",
    difficulty: "beginner",
    language: "python",
    description: "Every closing bracket must match the most recent open one.",
    code: [
      "def is_balanced(text):",
      '    pairs = {")": "(", "]": "[", "}": "{"}',
      "    stack = []",
      "    for ch in text:",
      "        if ch in pairs:",
      "            if not stack or stack.pop() != pairs[ch]:",
      "                return False",
      "        elif ch in pairs.values():",
      "            stack.append(ch)",
      "    return not stack",
    ],
    notes: [
      { lines: [1, 2], text: "pairs maps each closing bracket to the opening one it needs. The list stack holds brackets that are open and not yet closed." },
      { lines: [4, 6], text: "A closing bracket must match the most recently opened one, which is on top of the stack. If the stack is empty, or the top is the wrong kind, the text is not balanced." },
      { lines: [7, 8], text: "An opening bracket is pushed. It has to be closed before anything opened earlier." },
      { lines: [9, 9], text: "At the end the stack must be empty. If anything is left, a bracket was opened and never closed. Each character is handled once: O(n)." },
    ],
    solves: [],
  },
  {
    id: "queue-deque-python",
    title: "A queue with deque",
    topic: "stacks-queues",
    difficulty: "beginner",
    language: "python",
    description: "Add at the back, take from the front.",
    code: [
      "from collections import deque",
      "",
      "line = deque()",
      'line.append("ann")',
      'line.append("bo")',
      'line.append("cy")',
      "print(line[0])",
      "print(line.popleft())",
      "print(line.popleft())",
      "print(len(line))",
    ],
    notes: [
      { lines: [0, 2], text: "A deque is a double-ended queue. Unlike a plain list it can remove from the front in O(1) time." },
      { lines: [3, 5], text: "append() adds at the back. Ann joined first, so she is at the front." },
      { lines: [6, 6], text: "line[0] looks at the front without removing it. It prints ann." },
      { lines: [7, 8], text: "popleft() removes from the front: ann, then bo. First in, first out. (list.pop(0) does the same job but is O(n), because every other item has to shift.)" },
      { lines: [9, 9], text: "Only cy is left, so this prints 1." },
    ],
    solves: [],
  },
];

export const CODE_EXAMPLE_IDS = CODE_EXAMPLES.map((e) => e.id);
export const getCodeExample = (id: string): CodeExample | undefined => CODE_EXAMPLES.find((e) => e.id === id);
