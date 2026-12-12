// Tailoring a Live interview to a job posting without needing AI-written, unverified tests:
//  - the coding problem is chosen from the verified bank by how well it fits the posting, and
//  - the interviewer asks role-specific discussion questions around it (see /api/live/job-questions).
import { PROBLEMS } from "./problems";
import type { Difficulty, JobContext, LiveProblem, TypeChoice } from "./types";

/** Words a posting might use, per problem. Matching is by overlap, so these are deliberately plain. */
const KEYWORDS: Record<string, string[]> = {
  "algo-two-sum": ["hash", "hash map", "dictionary", "lookup", "array", "algorithms", "data structures", "search", "backend", "api", "performance", "complexity"],
  "algo-longest-unique": ["string", "strings", "sliding window", "text", "parsing", "streams", "deduplication", "search", "validation", "algorithms", "data structures"],
  "algo-min-window": ["string", "text processing", "search", "sliding window", "two pointers", "algorithms", "data structures", "indexing", "nlp", "text"],
  "debug-moving-average": ["debugging", "metrics", "analytics", "monitoring", "time series", "statistics", "dashboards", "observability", "data analysis", "numpy", "pandas"],
  "debug-merge-sorted": ["debugging", "merge", "sorting", "data pipelines", "etl", "batch", "data processing", "databases", "indexes", "sql", "streaming"],
  "debug-top-k": ["debugging", "ranking", "analytics", "search", "recommendation", "leaderboard", "sorting", "reporting", "aggregation", "data analysis", "machine learning"],
  "practical-phone": ["validation", "forms", "input", "frontend", "user input", "data cleaning", "normalization", "crm", "customer", "e-commerce", "web", "react", "ui"],
  "practical-logs": ["logging", "logs", "observability", "monitoring", "devops", "sre", "infrastructure", "kubernetes", "aws", "cloud", "incident", "data pipelines", "etl", "parsing", "reliability", "platform", "terraform"],
  "practical-rate-limit": ["rate limiting", "api", "apis", "backend", "microservices", "distributed systems", "scalability", "gateway", "throttling", "queues", "redis", "reliability", "performance", "system design", "networking", "platform", "django", "flask", "fastapi", "node"],
};

/** Seniority wording from a posting to the difficulty that fits it. */
export function difficultyForSeniority(seniority: string): Difficulty {
  const s = seniority.toLowerCase();
  if (/(staff|principal|senior|lead|sr\.?|architect|iii|iv)/.test(s)) return "hard";
  if (/(junior|jr\.?|entry|intern|graduate|new grad|associate|i\b)/.test(s)) return "easy";
  return "medium";
}

const terms = (job: Pick<JobContext, "techStack" | "focusAreas" | "roleTitle">): string[] => {
  const out = new Set<string>();
  for (const phrase of [...job.techStack, ...job.focusAreas, job.roleTitle]) {
    const p = phrase.toLowerCase().trim();
    if (p.length >= 3) out.add(p);
    for (const word of p.split(/[^a-z0-9+#.]+/)) if (word.length >= 3) out.add(word);
  }
  return [...out];
};

/** Posting terms that line up with a problem's keywords, for scoring and for telling the person why. */
export function matchedTerms(job: Pick<JobContext, "techStack" | "focusAreas" | "roleTitle"> | null | undefined, problem: LiveProblem): string[] {
  if (!job) return [];
  const keywords = KEYWORDS[problem.id] ?? [];
  const hits: string[] = [];
  for (const term of terms(job)) {
    const hit = keywords.find((k) => k === term || (term.length >= 4 && k.includes(term)) || (k.length >= 4 && term.includes(k)));
    if (hit && !hits.includes(hit)) hits.push(hit);
  }
  return hits;
}

/**
 * The problem for a lobby choice. A fixed type picks that type's problem. "match" (only meaningful with a job)
 * picks whichever problem at this difficulty fits the posting best, falling back to algorithms.
 */
export function pickProblemFor(
  job: Pick<JobContext, "techStack" | "focusAreas" | "roleTitle"> | null | undefined,
  type: TypeChoice,
  difficulty: Difficulty,
): { problem: LiveProblem; matched: string[] } {
  const pool = PROBLEMS.filter((p) => p.difficulty === difficulty);
  let problem: LiveProblem;
  if (type === "match" && job) {
    problem = pool.reduce((best, p) => (matchedTerms(job, p).length > matchedTerms(job, best).length ? p : best), pool[0]);
  } else {
    const t = type === "match" ? "algorithms" : type;
    problem = pool.find((p) => p.type === t) ?? PROBLEMS[0];
  }
  return { problem, matched: matchedTerms(job, problem) };
}
