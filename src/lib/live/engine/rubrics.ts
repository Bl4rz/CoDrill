// What a good interview of each problem looks like, written for the interviewer and never shown to the
// candidate. Server and tests only: like solutions.ts, never import this from a component.
import type { VisualId } from "./visuals";

export interface ProblemRubric {
  /** The ideas a strong solution uses */
  keyIdeas: string[];
  expectedComplexity: { time: string; space: string; why: string };
  edgeCases: string[];
  /** True answers to clarifying questions, so the interviewer never invents requirements */
  clarifications: { topic: string; answer: string }[];
  /** Common mistakes to watch for */
  pitfalls: string[];
  /** Follow-up questions that extend the problem */
  followUps: string[];
  /**
   * Words that would give the approach away. In a realistic interview the interviewer must not say them before
   * the candidate has, unless a significant hint was given.
   */
  answerTerms: string[];
  /** Visuals that fit this problem (Learning mode only) */
  visuals: VisualId[];
}

export const RUBRICS: Record<string, ProblemRubric> = {
  "algo-two-sum": {
    keyIdeas: ["For each number the needed partner is target minus the number", "Remember numbers already seen with their index for constant-time lookup"],
    expectedComplexity: { time: "O(n)", space: "O(n)", why: "one pass, one dictionary entry per number" },
    edgeCases: ["The same value twice (3 and 3)", "Negative numbers", "Zero", "Not using the same element twice"],
    clarifications: [
      { topic: "duplicates", answer: "Duplicate values can appear, but they are different elements at different indices." },
      { topic: "negative numbers", answer: "Yes, numbers can be negative or zero." },
      { topic: "no solution", answer: "Exactly one valid pair always exists, so no empty case is needed." },
      { topic: "order of result", answer: "Return the smaller index first." },
      { topic: "sorted input", answer: "No, the list is not sorted and must not be modified." },
    ],
    pitfalls: ["Checking every pair is O(n squared)", "Using the same index twice", "Returning values instead of indices"],
    followUps: ["What if the list were already sorted? Could you use less memory?", "What if there could be several valid pairs and you had to return all of them?", "How does this change if the list does not fit in memory?"],
    answerTerms: ["hash map", "hashmap", "dictionary", "complement", "hash table", "lookup table"],
    visuals: ["hash-lookup", "big-o"],
  },
  "algo-longest-unique": {
    keyIdeas: ["A window that never contains a repeated character", "Move the left edge past the previous occurrence of the repeated character", "Track the last index of each character"],
    expectedComplexity: { time: "O(n)", space: "O(k) for k distinct characters", why: "each character enters and leaves the window at most once" },
    edgeCases: ["Empty string", "All characters the same", "The repeat is outside the current window (abba)", "Spaces and symbols"],
    clarifications: [
      { topic: "case sensitivity", answer: "Yes, uppercase and lowercase are different characters." },
      { topic: "character set", answer: "Any characters: letters, digits, symbols and spaces." },
      { topic: "empty input", answer: "The answer for an empty string is 0." },
      { topic: "what to return", answer: "Only the length, not the substring itself." },
    ],
    pitfalls: ["Checking all substrings is O(n squared) or worse", "Moving the left edge backwards", "Resetting the window instead of sliding it"],
    followUps: ["How would you return the substring itself?", "How would it change for a stream of characters?", "What if the alphabet is only lowercase letters?"],
    answerTerms: ["sliding window", "two pointers", "last seen", "last index"],
    visuals: ["sliding-window", "big-o"],
  },
  "algo-min-window": {
    keyIdeas: ["Count the characters needed", "Expand the right edge until every needed character is covered", "Shrink the left edge while it still covers", "Track how many are still missing instead of comparing whole tables"],
    expectedComplexity: { time: "O(n + m)", space: "O(k) for the distinct characters of t", why: "each edge moves forward only" },
    edgeCases: ["t longer than s", "t has repeated characters (aa)", "t is empty", "Several shortest windows (leftmost wins)"],
    clarifications: [
      { topic: "duplicates in t", answer: "Yes, duplicates count: t = aa needs two a's." },
      { topic: "ties", answer: "If several windows have the shortest length, return the leftmost." },
      { topic: "no window", answer: "Return an empty string." },
      { topic: "empty t", answer: "Return an empty string." },
      { topic: "case", answer: "Case sensitive." },
    ],
    pitfalls: ["Ignoring duplicate counts in t", "Shrinking too far", "Re-scanning the window every step"],
    followUps: ["How would you handle a very long t?", "What changes if t is a set and duplicates do not matter?", "Could you return all shortest windows?"],
    answerTerms: ["sliding window", "two pointers", "missing count", "need count"],
    visuals: ["sliding-window", "big-o"],
  },
  "debug-moving-average": {
    keyIdeas: ["There are n minus k plus one windows", "Averages need true division, not integer division"],
    expectedComplexity: { time: "O(n times k), or O(n) with a running sum", space: "O(n) for the result", why: "each window sums k items unless a running sum is kept" },
    edgeCases: ["k larger than the list", "k equal to the list length", "k of 1"],
    clarifications: [
      { topic: "return type", answer: "A list of floats." },
      { topic: "k too big", answer: "Return an empty list." },
      { topic: "k of zero", answer: "k is at least 1." },
    ],
    pitfalls: ["Off-by-one in the range", "Integer division", "Slicing one element too few"],
    followUps: ["How would you do it in O(n) for large k?", "What if the numbers arrive as a stream?"],
    answerTerms: ["off by one", "n - k + 1", "integer division", "running sum"],
    visuals: ["off-by-one", "big-o"],
  },
  "debug-merge-sorted": {
    keyIdeas: ["After one list runs out the rest of the other must still be appended"],
    expectedComplexity: { time: "O(n + m)", space: "O(n + m)", why: "each element is copied once into the result" },
    edgeCases: ["One list empty", "Both empty", "All of one list smaller", "Duplicates"],
    clarifications: [
      { topic: "duplicates", answer: "Keep all duplicates." },
      { topic: "mutating inputs", answer: "Return a new list. Do not change the inputs." },
      { topic: "sorting", answer: "Both inputs are already sorted ascending." },
    ],
    pitfalls: ["Forgetting the leftover tail", "Using sort on the combined list when asked to merge", "Index out of range"],
    followUps: ["How would you merge k sorted lists?", "What if the lists are huge and arrive from disk?"],
    answerTerms: ["leftover", "remaining elements", "extend", "tail"],
    visuals: ["two-pointer-merge", "big-o"],
  },
  "debug-top-k": {
    keyIdeas: ["Sort by count descending, then word ascending", "Do not mutate the caller's list", "Counting with a dictionary"],
    expectedComplexity: { time: "O(n + u log u) for u distinct words", space: "O(u)", why: "counting is linear, sorting the distinct words dominates" },
    edgeCases: ["Ties in count", "k larger than the number of distinct words", "A single word"],
    clarifications: [
      { topic: "ties", answer: "Words with the same count are ordered alphabetically." },
      { topic: "k too big", answer: "Return all distinct words." },
      { topic: "mutation", answer: "The input list must not be changed." },
    ],
    pitfalls: ["Relying on dictionary order for ties", "Emptying the input with pop", "Sorting by count only"],
    followUps: ["Could you do better than a full sort when k is small?", "How would you keep the top k for a stream?"],
    answerTerms: ["tuple key", "tie break", "heap", "sort by count and word"],
    visuals: ["big-o"],
  },
  "practical-phone": {
    keyIdeas: ["Keep only digits", "Drop a leading country code 1 from 11 digits", "Validate the length, then format"],
    expectedComplexity: { time: "O(n)", space: "O(n)", why: "one pass over the characters" },
    edgeCases: ["Empty string", "Eleven digits not starting with 1", "Too few digits", "Letters and punctuation"],
    clarifications: [
      { topic: "country code", answer: "Only a leading 1 on exactly 11 digits is dropped." },
      { topic: "invalid input", answer: 'Return the string "invalid".' },
      { topic: "format", answer: "(XXX) XXX-XXXX." },
      { topic: "extensions", answer: "Not supported; treat extra digits as invalid." },
    ],
    pitfalls: ["Checking the length before removing the country code", "Regex that accepts too much", "Mutating a string in a loop"],
    followUps: ["How would you support international numbers?", "How would you test this thoroughly?"],
    answerTerms: ["isdigit", "regex", "strip non-digits"],
    visuals: [],
  },
  "practical-logs": {
    keyIdeas: ["Split each line into timestamp, level and message", "Message words can contain spaces: limit the split", "Skip malformed lines and unknown levels"],
    expectedComplexity: { time: "O(n) in the number of lines", space: "O(e) for the error messages", why: "one pass" },
    edgeCases: ["Empty list", "Line with fewer than three parts", "Lowercase or unknown level", "Message with many words"],
    clarifications: [
      { topic: "levels", answer: "Only INFO, WARN and ERROR are valid, case sensitive." },
      { topic: "malformed lines", answer: "Ignore them silently." },
      { topic: "levels with no lines", answer: "They do not appear in counts." },
      { topic: "order of errors", answer: "In the order they appear." },
    ],
    pitfalls: ["Splitting on every space and losing the message", "Counting unknown levels", "Crashing on short lines"],
    followUps: ["How would you do this for a log file too big for memory?", "How would you add a time window?"],
    answerTerms: ["split with maxsplit", "maxsplit", "partition"],
    visuals: [],
  },
  "practical-rate-limit": {
    keyIdeas: ["Only allowed requests count", "A queue of allowed timestamps; drop the ones that left the window", "Compare the queue size with the limit"],
    expectedComplexity: { time: "O(n) amortised", space: "O(limit)", why: "each timestamp is added and removed at most once" },
    edgeCases: ["Empty list", "Several requests at the same time", "Exactly on the window boundary", "Rejected requests must not count"],
    clarifications: [
      { topic: "boundary", answer: "A request at time t counts requests with timestamp greater than t minus window, up to t. A request exactly window seconds ago no longer counts." },
      { topic: "rejected requests", answer: "Rejected requests do not count toward the limit." },
      { topic: "same timestamp", answer: "Several requests can share a timestamp; handle them in order." },
      { topic: "sorting", answer: "The list is in ascending order." },
    ],
    pitfalls: ["Counting rejected requests", "Off-by-one at the window boundary", "Scanning the whole list for each request"],
    followUps: ["How would you do this across several servers?", "What are the trade-offs against a token bucket?", "How would you reduce memory for a huge limit?"],
    answerTerms: ["queue", "deque", "sliding window log", "token bucket"],
    visuals: ["queue-window", "big-o"],
  },
};

export const rubricFor = (id: string): ProblemRubric | undefined => RUBRICS[id];
