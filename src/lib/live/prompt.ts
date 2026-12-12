// Small, pure helpers shared by the live interview engine: fencing untrusted text, describing a job posting,
// summarising code changes, and cleaning up what the model says before it is shown or spoken.
import type { JobContext } from "./types";

/**
 * Candidate text goes inside tagged blocks. Break any closing tag they might type, so their text
 * cannot end the block early and pass for the interviewer's own instructions.
 */
export function neutralize(text: string): string {
  return text.replace(/<\/?\s*(candidate_said|candidate_code|run_output|job_context|job_question)/gi, (m) => m.replace("<", "(").replace("/", ""));
}

/** The job the candidate chose, as data. The interviewer uses it to frame questions, never to speak for an employer. */
export function describeJob(job: JobContext | null | undefined): string {
  if (!job) return "No job posting was added: this is a general practice interview.";
  return [
    "JOB CONTEXT. The candidate added a job posting to practice for. This is a practice interview, not run by or for that employer.",
    "<job_context>",
    `Role: ${neutralize(job.roleTitle)}`,
    `Seniority: ${neutralize(job.seniority)}`,
    `Tech stack: ${job.techStack.map(neutralize).join(", ") || "not stated"}`,
    `Focus areas: ${job.focusAreas.map(neutralize).join(", ") || "not stated"}`,
    "</job_context>",
    "Use it to make your framing and follow-ups relevant to this role, for example by relating the problem to the kind of systems this role works on. " +
      "Never claim to represent the employer, never invent facts about the company, and never suggest anything about whether they would be hired.",
  ].join("\n");
}

/** A short, honest description of what changed between two versions of the code. */
export function summarizeChanges(previous: string | null, next: string): string | null {
  if (previous === null) return null;
  if (previous === next) return "No changes since you last looked.";
  const before = previous.split("\n");
  const after = next.split("\n");
  const beforeSet = new Set(before);
  const afterSet = new Set(after);
  const added = after.filter((l) => l.trim() && !beforeSet.has(l));
  const removed = before.filter((l) => l.trim() && !afterSet.has(l));
  const parts: string[] = [`${added.length} line${added.length === 1 ? "" : "s"} added, ${removed.length} removed.`];
  if (added.length) parts.push("Added:\n" + added.slice(0, 8).map((l) => "+ " + l.slice(0, 120)).join("\n"));
  if (removed.length) parts.push("Removed:\n" + removed.slice(0, 5).map((l) => "- " + l.slice(0, 120)).join("\n"));
  return parts.join("\n").slice(0, 1400);
}

/** The model occasionally says the same thing twice in a row. If the whole reply is one block repeated, keep one copy. */
export function collapseRepeat(text: string): string {
  const n = text.length;
  for (let i = Math.floor(n * 0.4); i <= Math.ceil(n * 0.6); i++) {
    const a = text.slice(0, i).trim();
    if (a.length > 15 && a === text.slice(i).trim()) return a;
  }
  return text;
}

/** Make a model reply safe to show and speak: no markdown, no code fences, no role prefix, bounded length. */
export function sanitizeReply(text: string): string {
  let out = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s*(interviewer|ai|assistant)\s*:\s*/i, "")
    .replace(/[*`]+/g, "")
    .replace(/^\s*#+\s*/gm, "")
    .replace(/(^|\s)>+\s/g, "$1")
    // _emphasis_ goes, but identifiers like two_sum keep their underscores
    .replace(/(^|\s)_([^_\s][^_]*?)_(?=\s|[.,!?;:]|$)/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
  out = collapseRepeat(out);
  if (out.length > 600) {
    const cut = out.slice(0, 600);
    const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
    out = end > 200 ? cut.slice(0, end + 1) : cut.trimEnd() + "...";
  }
  return out;
}
