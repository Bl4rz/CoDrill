// The approved learning resources. The interviewer can only point at something that is listed in
// resources.json, by its id. It never writes a URL: a link is built here, from a stored, validated video id.
// resources.json is plain data so scripts/verify-learning-resources.mjs can re-check every entry on its own.
import { z } from "zod";
import data from "./resources.json";

export const TOPICS = [
  "binary-search",
  "hash-maps",
  "linked-lists",
  "recursion",
  "complexity",
  "sliding-window",
  "two-pointers",
  "stacks-queues",
  "sorting",
  "binary-trees",
  "graph-traversal",
  "dynamic-programming",
  "system-design",
] as const;
export type TopicId = (typeof TOPICS)[number];

export const TOPIC_LABEL: Record<TopicId, string> = {
  "binary-search": "Binary search",
  "hash-maps": "Hash maps",
  "linked-lists": "Linked lists",
  recursion: "Recursion",
  complexity: "Running time",
  "sliding-window": "Sliding window",
  "two-pointers": "Two pointers",
  "stacks-queues": "Stacks and queues",
  sorting: "Sorting",
  "binary-trees": "Binary trees",
  "graph-traversal": "Graph traversal",
  "dynamic-programming": "Dynamic programming",
  "system-design": "System design",
};

export const DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

const videoId = z.string().regex(/^[A-Za-z0-9_-]{11}$/);

const base = {
  id: z.string().regex(/^[a-z0-9-]{3,48}$/),
  topic: z.enum(TOPICS),
  difficulty: z.enum(DIFFICULTIES),
  title: z.string().min(3).max(90),
  description: z.string().min(10).max(220),
  attribution: z.object({ author: z.string().min(1), source: z.string().min(1), license: z.string().min(1) }),
  availability: z.object({
    status: z.enum(["available", "unavailable"]),
    checkedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    method: z.enum(["youtube-oembed", "in-repo"]),
    note: z.string().max(200).optional(),
  }),
};

const videoSchema = z.object({
  ...base,
  kind: z.literal("video"),
  videoId,
  // Must be exactly the canonical watch link for videoId, so a URL and an id can never disagree.
  url: z.string(),
  verifiedTitle: z.string().min(1),
});
const imageSchema = z.object({
  ...base,
  kind: z.literal("image"),
  // Only files served from this site, under /learn/.
  src: z.string().regex(/^\/learn\/[a-z0-9-]+\.svg$/),
  alt: z.string().min(20).max(300),
});
const fileSchema = z.object({ version: z.literal(1), resources: z.array(z.discriminatedUnion("kind", [videoSchema, imageSchema])) });

export type VideoResource = z.infer<typeof videoSchema>;
export type ImageResource = z.infer<typeof imageSchema>;
export type Resource = VideoResource | ImageResource;

function load(): Resource[] {
  const parsed = fileSchema.parse(data);
  const seen = new Set<string>();
  for (const r of parsed.resources) {
    if (seen.has(r.id)) throw new Error(`Duplicate learning resource id: ${r.id}`);
    seen.add(r.id);
    if (r.kind === "video" && r.url !== `https://www.youtube.com/watch?v=${r.videoId}`) throw new Error(`Resource ${r.id}: url does not match its videoId`);
    if (r.availability.method === "youtube-oembed" && r.kind !== "video") throw new Error(`Resource ${r.id}: only videos are checked with oEmbed`);
  }
  return parsed.resources;
}

export const RESOURCES: readonly Resource[] = load();

export const isResourceId = (x: unknown): x is string => typeof x === "string" && RESOURCES.some((r) => r.id === x);

/** A resource the interviewer may point at right now: it exists and was available the last time it was checked. */
export function getAvailableResource(id: string, kind?: Resource["kind"]): Resource | null {
  const r = RESOURCES.find((x) => x.id === id);
  if (!r || r.availability.status !== "available") return null;
  return kind && r.kind !== kind ? null : r;
}

export function availableResources(kind?: Resource["kind"]): Resource[] {
  return RESOURCES.filter((r) => r.availability.status === "available" && (!kind || r.kind === kind));
}

/** The address of the embedded player. youtube-nocookie.com sets no tracking cookies until a video is played. */
export function embedUrl(v: VideoResource): string {
  return `https://www.youtube-nocookie.com/embed/${v.videoId}?rel=0&modestbranding=1&playsinline=1`;
}
