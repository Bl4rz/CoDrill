// Visual demonstrations the interviewer can offer in Learning mode. The AI only ever names one by id from
// this closed list; the pictures themselves are fixed, interactive components (components/live/Visuals.tsx),
// so a model can never make one up, and nothing it writes is rendered as markup.
export const VISUAL_IDS = ["hash-lookup", "sliding-window", "two-pointer-merge", "queue-window", "big-o", "off-by-one"] as const;
export type VisualId = (typeof VISUAL_IDS)[number];

export const VISUALS: Record<VisualId, { title: string; blurb: string }> = {
  "hash-lookup": { title: "Looking things up in a hash map", blurb: "Walk through two numbers that add up to a target, one step at a time." },
  "sliding-window": { title: "A sliding window over a string", blurb: "See the window grow and shrink as it moves along." },
  "two-pointer-merge": { title: "Merging two sorted lists", blurb: "Two pointers, one smaller value at a time." },
  "queue-window": { title: "A queue of recent requests", blurb: "Old requests fall off the front as time moves on." },
  "big-o": { title: "How running time grows", blurb: "Compare n, n log n and n squared as the input gets bigger." },
  "off-by-one": { title: "Counting windows", blurb: "How many windows of size k fit in a list of n?" },
};

export const isVisualId = (x: unknown): x is VisualId => typeof x === "string" && (VISUAL_IDS as readonly string[]).includes(x);
