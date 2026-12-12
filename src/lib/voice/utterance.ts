// Small pure rules about what was heard. Kept apart from the controller so each can be tested alone.

export const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const FILLERS = new Set(["um", "uh", "umm", "uhh", "hmm", "hm", "mm", "mmm", "er", "erm", "ah", "eh", "oh"]);

/** Is there anything in this worth sending? A cough or an "um" is not an answer. */
export function isMeaningful(text: string): boolean {
  const words = norm(text)
    .split(" ")
    .filter((w) => w && !FILLERS.has(w));
  return words.some((w) => w.length >= 2 || /^\d$/.test(w));
}

// Words a sentence cannot sensibly end on. Hearing one means the person has paused mid-thought.
const DANGLING = new Set([
  "and", "but", "so", "because", "or", "then", "the", "a", "an", "to", "of", "with", "that", "which", "if", "when", "while", "for",
  "in", "on", "by", "as", "is", "are", "was", "will", "would", "can", "could", "should", "i", "we", "it", "my", "our", "than", "like",
  "also", "first", "second", "next", "after", "before", "where", "what", "how", "its", "this", "these",
]);

/** Does this sound like the speaker has paused in the middle of a thought rather than finished? */
export function looksIncomplete(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (/[,;:\-–—]$/.test(t)) return true;
  const last = norm(t).split(" ").pop() ?? "";
  return DANGLING.has(last) || FILLERS.has(last);
}

/**
 * Add a newly finished phrase to what has been heard so far, without repeating it. Recognizers sometimes
 * deliver the same phrase twice, or deliver the phrase again with more words on the end.
 */
export function mergeFinal(prev: string, next: string): { text: string; added: boolean } {
  const pn = norm(prev);
  const nn = norm(next);
  if (!nn) return { text: prev, added: false };
  if (!pn) return { text: next.trim(), added: true };
  if (pn === nn || pn.endsWith(nn)) return { text: prev, added: false };
  if (nn.startsWith(pn)) return { text: next.trim(), added: true };
  if (nn.split(" ").length >= 3 && pn.includes(nn)) return { text: prev, added: false };
  // The new phrase starts with the last few words already heard: join them up instead of saying them twice.
  const pw = pn.split(" ");
  const nw = nn.split(" ");
  const nextWords = next.trim().split(/\s+/);
  for (let k = Math.min(pw.length, nw.length - 1, 8); k >= 2; k--) {
    if (pw.slice(-k).join(" ") === nw.slice(0, k).join(" ")) return { text: `${prev.trim()} ${nextWords.slice(k).join(" ")}`, added: true };
  }
  return { text: `${prev.trim()} ${next.trim()}`, added: true };
}

/**
 * Is this (probably) the interviewer's own voice coming back through the speakers? Only phrases of four
 * or more words are judged, because a short answer like "yes" must never be thrown away.
 */
export function isEcho(text: string, interviewerLines: string[]): boolean {
  const words = norm(text).split(" ").filter(Boolean);
  if (words.length < 4) return false;
  for (const line of interviewerLines) {
    const set = new Set(norm(line).split(" "));
    const hit = words.filter((w) => set.has(w)).length;
    if (hit / words.length >= 0.8) return true;
  }
  return false;
}
