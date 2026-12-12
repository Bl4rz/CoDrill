// The Codrill Live problem bank. Curated, not AI-written: every problem has a reference
// solution (in solutions.ts, which the browser never imports), and tests/live/problems.test.ts
// runs that solution and the starter code through real Python, so a wrong test can't reach a
// candidate. One problem per interview type and difficulty. All of them are Python functions.
import type { Difficulty, InterviewType, LiveProblem } from "./types";

export const PROBLEMS: LiveProblem[] = [
  // ---------------------------------------------------------------- algorithms
  {
    id: "algo-two-sum",
    type: "algorithms",
    difficulty: "easy",
    title: "Two Sum",
    statement:
      "Given a list of integers `nums` and an integer `target`, return the indices of the two numbers that add up to `target`.\n\n" +
      "Exactly one pair works. Return the smaller index first. You may not use the same element twice.",
    examples: [
      { input: "nums = [2, 7, 11, 15], target = 9", output: "[0, 1]", explanation: "2 + 7 = 9" },
      { input: "nums = [3, 3], target = 6", output: "[0, 1]" },
    ],
    constraints: ["2 <= len(nums) <= 10,000", "Exactly one valid pair exists"],
    functionName: "two_sum",
    starterCode: 'def two_sum(nums, target):\n    """Return [i, j] with i < j and nums[i] + nums[j] == target."""\n    pass\n',
    tests: [
      { args: [[2, 7, 11, 15], 9], expected: [0, 1] },
      { args: [[3, 2, 4], 6], expected: [1, 2] },
      { args: [[3, 3], 6], expected: [0, 1] },
      { args: [[-1, -2, -3, -4, -5], -8], expected: [2, 4] },
      { args: [[0, 4, 3, 0], 0], expected: [0, 3] },
      { args: [[1, 5, 9, 14, 20], 34], expected: [3, 4] },
      { args: [[5, 75, 25], 100], expected: [1, 2] },
    ],
    hints: [
      "Checking every pair works, but how many pairs is that for a long list?",
      "For each number, you know exactly which other number you need. How could you look that up quickly?",
      "A dictionary from value to index lets you check for the complement in one step.",
    ],
    topics: ["hash maps", "arrays", "time complexity"],
  },
  {
    id: "algo-longest-unique",
    type: "algorithms",
    difficulty: "medium",
    title: "Longest Substring Without Repeats",
    statement:
      "Given a string `s`, return the length of the longest substring that contains no repeated character.\n\n" +
      "A substring is a contiguous run of characters, so `abc` is a substring of `abcd` but `acd` is not.",
    examples: [
      { input: 's = "abcabcbb"', output: "3", explanation: 'The answer is "abc".' },
      { input: 's = "bbbbb"', output: "1" },
      { input: 's = "pwwkew"', output: "3", explanation: 'The answer is "wke".' },
    ],
    constraints: ["0 <= len(s) <= 50,000", "s contains letters, digits, symbols and spaces"],
    functionName: "longest_unique_substring",
    starterCode: 'def longest_unique_substring(s):\n    """Return the length of the longest substring with no repeated characters."""\n    pass\n',
    tests: [
      { args: ["abcabcbb"], expected: 3 },
      { args: ["bbbbb"], expected: 1 },
      { args: ["pwwkew"], expected: 3 },
      { args: [""], expected: 0 },
      { args: ["dvdf"], expected: 3 },
      { args: ["abba"], expected: 2 },
      { args: ["tmmzuxt"], expected: 5 },
      { args: ["a"], expected: 1 },
    ],
    hints: [
      "Think about a window over the string. What makes the window invalid?",
      "When a character repeats, how far does the left edge of the window have to move?",
      "Remember the last index of each character, and only move the left edge forward, never back.",
    ],
    topics: ["sliding window", "hash maps", "strings"],
  },
  {
    id: "algo-min-window",
    type: "algorithms",
    difficulty: "hard",
    title: "Minimum Window Substring",
    statement:
      "Given strings `s` and `t`, return the shortest substring of `s` that contains every character of `t`, " +
      "counting duplicates. If no such substring exists, return an empty string.\n\n" +
      "If several windows share the shortest length, return the leftmost one. If `t` is empty, return an empty string.",
    examples: [
      { input: 's = "ADOBECODEBANC", t = "ABC"', output: '"BANC"' },
      { input: 's = "a", t = "aa"', output: '""', explanation: "s has only one a, but t needs two." },
    ],
    constraints: ["0 <= len(t) <= len(s) <= 100,000", "Uppercase and lowercase letters are different characters"],
    functionName: "min_window",
    starterCode: 'def min_window(s, t):\n    """Return the shortest substring of s containing all characters of t, or ""."""\n    pass\n',
    tests: [
      { args: ["ADOBECODEBANC", "ABC"], expected: "BANC" },
      { args: ["a", "a"], expected: "a" },
      { args: ["a", "aa"], expected: "" },
      { args: ["aa", "aa"], expected: "aa" },
      { args: ["ab", "b"], expected: "b" },
      { args: ["abcdebdde", "bde"], expected: "deb" },
      { args: ["cabwefgewcwaefgcf", "cae"], expected: "cwae" },
      { args: ["xyz", ""], expected: "" },
    ],
    hints: [
      "Start with a window that grows on the right until it covers everything in t.",
      "Once it covers t, shrink from the left while it still does. Which counts tell you it still covers?",
      "Track how many characters are still missing instead of comparing whole count tables each step.",
    ],
    topics: ["sliding window", "two pointers", "hash maps"],
  },

  // ----------------------------------------------------------------- debugging
  {
    id: "debug-moving-average",
    type: "debugging",
    difficulty: "easy",
    title: "Moving Average",
    statement:
      "`moving_average(nums, k)` should return the average of every window of `k` consecutive numbers, as floats, " +
      "in order. If `k` is larger than the list, return an empty list.\n\n" +
      "The code below gives wrong answers. Find what is wrong and fix it.",
    examples: [
      { input: "nums = [1, 2, 3, 4, 5], k = 2", output: "[1.5, 2.5, 3.5, 4.5]" },
      { input: "nums = [10, 20, 30], k = 3", output: "[20.0]" },
    ],
    constraints: ["1 <= k", "nums contains integers"],
    functionName: "moving_average",
    starterCode:
      "def moving_average(nums, k):\n    result = []\n    for i in range(len(nums) - k):\n        window = nums[i:i + k]\n        result.append(sum(window) // k)\n    return result\n",
    tests: [
      { args: [[1, 2, 3, 4, 5], 2], expected: [1.5, 2.5, 3.5, 4.5] },
      { args: [[10, 20, 30], 3], expected: [20.0] },
      { args: [[5], 1], expected: [5.0] },
      { args: [[1, 2, 3, 4], 4], expected: [2.5] },
      { args: [[4, 4, 4, 4], 2], expected: [4.0, 4.0, 4.0] },
      { args: [[1, 2], 3], expected: [] },
    ],
    hints: [
      "Try the first example by hand and compare it with what the code returns.",
      "How many windows of size k fit in a list of length n? Check the range bound.",
      "There are two separate bugs: one in how many windows are visited, one in the arithmetic.",
    ],
    topics: ["off-by-one errors", "integer division", "slicing"],
  },
  {
    id: "debug-merge-sorted",
    type: "debugging",
    difficulty: "medium",
    title: "Merge Two Sorted Lists",
    statement:
      "`merge_sorted(a, b)` should merge two already-sorted lists into one new sorted list, keeping duplicates.\n\n" +
      "It works for some inputs and silently loses numbers for others. Find the bug and fix it.",
    examples: [
      { input: "a = [1, 3, 5], b = [2, 4, 6]", output: "[1, 2, 3, 4, 5, 6]" },
      { input: "a = [1, 2], b = [3, 4, 5]", output: "[1, 2, 3, 4, 5]" },
    ],
    constraints: ["Both lists are sorted ascending", "Either list may be empty"],
    functionName: "merge_sorted",
    starterCode:
      "def merge_sorted(a, b):\n    merged = []\n    i = j = 0\n    while i < len(a) and j < len(b):\n        if a[i] <= b[j]:\n            merged.append(a[i])\n            i += 1\n        else:\n            merged.append(b[j])\n            j += 1\n    return merged\n",
    tests: [
      { args: [[1, 3, 5], [2, 4, 6]], expected: [1, 2, 3, 4, 5, 6] },
      { args: [[1, 2], [3, 4, 5]], expected: [1, 2, 3, 4, 5] },
      { args: [[], [1]], expected: [1] },
      { args: [[2, 2], [2]], expected: [2, 2, 2] },
      { args: [[5], [1, 2, 3]], expected: [1, 2, 3, 5] },
      { args: [[], []], expected: [] },
    ],
    hints: [
      "Which inputs give the right answer and which don't? What do the failing ones have in common?",
      "Look at what is left over when the loop stops.",
      "When one list runs out, the rest of the other list still needs to be added.",
    ],
    topics: ["loop invariants", "two pointers", "edge cases"],
  },
  {
    id: "debug-top-k",
    type: "debugging",
    difficulty: "hard",
    title: "Top K Frequent Words",
    statement:
      "`top_k_frequent(words, k)` should return the `k` most frequent words, most frequent first. " +
      "Words with the same count must be ordered alphabetically. If there are fewer than `k` distinct words, return them all.\n\n" +
      "The code passes some cases and fails others. It also changes the list you give it. Find everything that is wrong and fix it.",
    examples: [
      { input: 'words = ["i", "love", "leetcode", "i", "love", "coding"], k = 2', output: '["i", "love"]' },
      { input: 'words = ["b", "a", "b", "a"], k = 2', output: '["a", "b"]', explanation: "Tied counts are alphabetical." },
    ],
    constraints: ["1 <= k", "Words are lowercase strings"],
    functionName: "top_k_frequent",
    starterCode:
      "def top_k_frequent(words, k):\n    counts = {}\n    while words:\n        word = words.pop()\n        counts[word] = counts.get(word, 0) + 1\n    ordered = sorted(counts, key=counts.get, reverse=True)\n    return ordered[:k]\n",
    tests: [
      { args: [["i", "love", "leetcode", "i", "love", "coding"], 2], expected: ["i", "love"] },
      { args: [["the", "day", "is", "sunny", "the", "the", "the", "sunny", "is", "is"], 4], expected: ["the", "is", "sunny", "day"] },
      { args: [["b", "a", "b", "a"], 2], expected: ["a", "b"] },
      { args: [["x"], 1], expected: ["x"] },
      { args: [["z", "y", "x"], 2], expected: ["x", "y"] },
      { args: [["a", "b", "c"], 5], expected: ["a", "b", "c"] },
    ],
    hints: [
      "Run it twice on the same list. Does the second call behave the same?",
      "When two words have the same count, what decides their order right now?",
      "Sort by a tuple so count is descending and the word breaks ties alphabetically, and stop modifying `words`.",
    ],
    topics: ["sorting keys", "stable ordering", "mutating arguments"],
  },

  // ----------------------------------------------------------------- practical
  {
    id: "practical-phone",
    type: "practical",
    difficulty: "easy",
    title: "Normalize Phone Numbers",
    statement:
      "Write `normalize_phone(raw)` that cleans up a US phone number.\n\n" +
      "Keep only the digits. If there are 11 digits and the first is `1`, drop it. If exactly 10 digits remain, " +
      'return them formatted as `(415) 555-2671`. Anything else is invalid: return the string `"invalid"`.',
    examples: [
      { input: '"415-555-2671"', output: '"(415) 555-2671"' },
      { input: '"+1 (415) 555 2671"', output: '"(415) 555-2671"' },
      { input: '"555-2671"', output: '"invalid"' },
    ],
    constraints: ["raw is any string", "Separators can be spaces, dashes, dots, parentheses or a leading +"],
    functionName: "normalize_phone",
    starterCode: 'def normalize_phone(raw):\n    """Return a phone number as (XXX) XXX-XXXX, or "invalid"."""\n    pass\n',
    tests: [
      { args: ["415-555-2671"], expected: "(415) 555-2671" },
      { args: ["+1 (415) 555 2671"], expected: "(415) 555-2671" },
      { args: ["4155552671"], expected: "(415) 555-2671" },
      { args: ["555-2671"], expected: "invalid" },
      { args: ["1-800-555-0199"], expected: "(800) 555-0199" },
      { args: ["(415)555-267"], expected: "invalid" },
      { args: ["24155552671"], expected: "invalid" },
      { args: [""], expected: "invalid" },
    ],
    hints: [
      "Separate the problem into two steps: clean the input, then format it.",
      "Which strings have the right number of digits but start with a country code?",
      "Check the length after you remove the leading 1, not before.",
    ],
    topics: ["string handling", "validation", "edge cases"],
  },
  {
    id: "practical-logs",
    type: "practical",
    difficulty: "medium",
    title: "Summarize Log Lines",
    statement:
      "Each log line looks like `<timestamp> <LEVEL> <message words...>`, for example `2024-05-01T10:00:00 ERROR db timeout`.\n\n" +
      'Write `summarize_logs(lines)` returning a dictionary with two keys: `"counts"`, a dictionary from level to how many lines had it, ' +
      'and `"errors"`, the messages of the ERROR lines in order. Valid levels are INFO, WARN and ERROR. Ignore any line that is malformed ' +
      "(fewer than three parts) or has another level.",
    examples: [
      {
        input: '["2024-05-01T10:00:00 INFO start", "2024-05-01T10:00:05 ERROR db timeout"]',
        output: '{"counts": {"INFO": 1, "ERROR": 1}, "errors": ["db timeout"]}',
      },
    ],
    constraints: ["Messages can contain spaces", "Levels are case sensitive", "Levels with no lines do not appear in counts"],
    functionName: "summarize_logs",
    starterCode: 'def summarize_logs(lines):\n    """Return {"counts": {...}, "errors": [...]}."""\n    pass\n',
    tests: [
      {
        args: [["2024-05-01T10:00:00 INFO start", "2024-05-01T10:00:05 ERROR db timeout"]],
        expected: { counts: { INFO: 1, ERROR: 1 }, errors: ["db timeout"] },
      },
      { args: [[]], expected: { counts: {}, errors: [] } },
      {
        args: [["t1 WARN disk almost full", "t2 WARN disk almost full", "t3 INFO ok"]],
        expected: { counts: { WARN: 2, INFO: 1 }, errors: [] },
      },
      { args: [["bad line", "t1 ERROR", "t2 DEBUG noisy", "t3 error lowercase"]], expected: { counts: {}, errors: [] } },
      {
        args: [["t1 ERROR first failure", "t2 INFO fine", "t3 ERROR second failure here"]],
        expected: { counts: { ERROR: 2, INFO: 1 }, errors: ["first failure", "second failure here"] },
      },
    ],
    hints: [
      "How many pieces does a valid line split into if the message can contain spaces?",
      "`split` takes a maximum number of splits. What number keeps the message in one piece?",
      "Build the counts and the error list in a single pass over the lines.",
    ],
    topics: ["parsing", "dictionaries", "input validation"],
  },
  {
    id: "practical-rate-limit",
    type: "practical",
    difficulty: "hard",
    title: "Sliding Window Rate Limiter",
    statement:
      "A service allows at most `limit` requests in any sliding window of `window` seconds.\n\n" +
      "Write `rate_limit(requests, limit, window)`. `requests` is a list of request timestamps in seconds, in ascending order. " +
      "Return a list of booleans: `True` if that request is allowed and `False` if it is rejected.\n\n" +
      "A request at time `t` is allowed if fewer than `limit` previously allowed requests happened after `t - window`, " +
      "up to and including `t`. Rejected requests do not count toward the limit.",
    examples: [
      { input: "requests = [1, 2, 3, 4, 5], limit = 3, window = 10", output: "[True, True, True, False, False]" },
      {
        input: "requests = [1, 2, 3, 11, 12, 13], limit = 2, window = 10",
        output: "[True, True, False, True, True, False]",
        explanation: "At time 11 the request at time 1 is no longer inside the window.",
      },
    ],
    constraints: ["0 <= len(requests) <= 100,000", "limit >= 1, window >= 1", "Several requests can share a timestamp"],
    functionName: "rate_limit",
    starterCode: 'def rate_limit(requests, limit, window):\n    """Return a list of booleans: allowed or rejected for each request."""\n    pass\n',
    tests: [
      { args: [[1, 2, 3, 4, 5], 3, 10], expected: [true, true, true, false, false] },
      { args: [[1, 2, 3, 11, 12, 13], 2, 10], expected: [true, true, false, true, true, false] },
      { args: [[], 5, 5], expected: [] },
      { args: [[5, 5, 5], 2, 1], expected: [true, true, false] },
      { args: [[1, 10, 19, 28], 1, 9], expected: [true, true, true, true] },
      { args: [[1, 2], 1, 1], expected: [true, true] },
      { args: [[1, 2, 3, 4, 5, 6], 1, 3], expected: [true, false, false, true, false, false] },
    ],
    hints: [
      "Which earlier requests matter when a new one arrives?",
      "Requests that fell out of the window can never matter again. What structure lets you discard them cheaply?",
      "Keep a queue of allowed timestamps, pop from the front while they are too old, then compare its size with the limit.",
    ],
    topics: ["queues", "sliding window", "time complexity"],
  },
];

const byId = new Map(PROBLEMS.map((p) => [p.id, p]));

export function getProblem(id: string): LiveProblem | undefined {
  return byId.get(id);
}

/** Pick the problem for a lobby choice. */
export function pickProblem(type: InterviewType, difficulty: Difficulty): LiveProblem {
  return PROBLEMS.find((p) => p.type === type && p.difficulty === difficulty) ?? PROBLEMS[0];
}
