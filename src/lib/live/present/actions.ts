// The only way the interviewer can put something on the shared presentation panel: a small action that is
// validated here. It names a view, or an item from a closed registry (visual demonstration, curated video,
// illustration, annotated example), plus a few bounded numbers or lowercase words for the demonstrations.
// It can never carry HTML, script, a URL or free text. Anything that does not validate is dropped.
import { z } from "zod";
import { isVisualId, VISUALS, VISUAL_IDS, type VisualId } from "../engine/visuals";
import { getCodeExample } from "./codeExamples";
import { getAvailableResource } from "./resources";
import {
  BINARY_DEFAULT,
  HASH_DEFAULT,
  LIST_DEFAULT,
  LIST_OPS,
  REC_DEFAULT,
  REC_FUNCTIONS,
  REC_LIMITS,
  SORT_ALGOS,
  SORT_DEFAULT,
  SORT_LIMITS,
  SQ_DEFAULT,
  SQ_STRUCTURES,
  type BinaryParams,
  type HashParams,
  type ListParams,
  type RecParams,
  type SQParams,
  type SortParams,
} from "./steps";

export const PRESENT_KINDS = ["workspace", "visual", "video", "image", "code_example", "close"] as const;
export type PresentKind = (typeof PRESENT_KINDS)[number];

const int = (min: number, max: number) => z.number().int().min(min).max(max);
const word = z.string().regex(/^[a-z0-9]{1,8}$/);

/** Every knob a model can turn. Each is bounded, and each applies to one demonstration only. */
export const visualParamsSchema = z.strictObject({
  array: z.array(int(-999, 999)).min(3).max(16).optional(),
  target: int(-999, 999).optional(),
  keys: z.array(word).min(2).max(8).optional(),
  lookup: word.optional(),
  values: z.array(int(0, 99)).min(2).max(8).optional(),
  op: z.enum(LIST_OPS).optional(),
  value: int(0, 99).optional(),
  fn: z.enum(REC_FUNCTIONS).optional(),
  n: int(1, 6).optional(),
  algo: z.enum(SORT_ALGOS).optional(),
  structure: z.enum(SQ_STRUCTURES).optional(),
});
export type VisualParams = z.infer<typeof visualParamsSchema>;

const idString = z.string().regex(/^[a-z0-9-]{3,48}$/);

export const presentActionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("workspace"), view: z.enum(["code", "whiteboard"]) }),
  z.strictObject({ kind: z.literal("visual"), id: z.enum(VISUAL_IDS), params: visualParamsSchema.optional() }),
  z.strictObject({ kind: z.literal("video"), id: idString }),
  z.strictObject({ kind: z.literal("image"), id: idString }),
  z.strictObject({ kind: z.literal("code_example"), id: idString }),
  z.strictObject({ kind: z.literal("close") }),
]);
export type PresentAction = z.infer<typeof presentActionSchema>;

export type ResolvedVisual =
  | { id: VisualId; kind: "legacy" }
  | { id: "binary-search"; kind: "stepper"; params: BinaryParams }
  | { id: "hash-map"; kind: "stepper"; params: HashParams }
  | { id: "linked-list"; kind: "stepper"; params: ListParams }
  | { id: "recursion"; kind: "stepper"; params: RecParams }
  | { id: "sorting"; kind: "stepper"; params: SortParams }
  | { id: "stack-queue"; kind: "stepper"; params: SQParams };

/**
 * Turn the (optional, bounded) parameters into exactly what one demonstration needs. Missing ones take the
 * default. If any given one does not fit the demonstration, all of them are dropped and the default is shown,
 * and `reset` says so.
 */
export function resolveVisual(id: VisualId, raw?: VisualParams): { visual: ResolvedVisual; reset: boolean } {
  const p = raw ?? {};
  if (VISUALS[id].kind === "legacy") return { visual: { id, kind: "legacy" }, reset: false };
  switch (id) {
    case "binary-search": {
      const array = p.array ?? BINARY_DEFAULT.array;
      const target = p.target ?? (p.array ? array[Math.floor(array.length / 2)] : BINARY_DEFAULT.target);
      return { visual: { id, kind: "stepper", params: { array, target } }, reset: false };
    }
    case "hash-map": {
      const keys = p.keys ?? HASH_DEFAULT.keys;
      const lookup = p.lookup ?? (p.keys ? keys[keys.length - 1] : HASH_DEFAULT.lookup);
      return { visual: { id, kind: "stepper", params: { keys, lookup } }, reset: false };
    }
    case "linked-list": {
      const values = p.values ?? LIST_DEFAULT.values;
      const op = p.op ?? LIST_DEFAULT.op;
      const value = p.value ?? (p.values ? values[Math.floor(values.length / 2)] : LIST_DEFAULT.value);
      return { visual: { id, kind: "stepper", params: { values, op, value } }, reset: false };
    }
    case "recursion": {
      const fn = p.fn ?? REC_DEFAULT.fn;
      const n = p.n ?? REC_DEFAULT.n;
      const { min, max } = REC_LIMITS[fn];
      if (n < min || n > max) return { visual: { id, kind: "stepper", params: REC_DEFAULT }, reset: true };
      return { visual: { id, kind: "stepper", params: { fn, n } }, reset: false };
    }
    case "sorting": {
      const algo = p.algo ?? SORT_DEFAULT.algo;
      const array = p.array ?? SORT_DEFAULT.array;
      // Long lists make a run too long to follow, so a list outside the limits means the default one is shown.
      if (array.length < SORT_LIMITS.min || array.length > SORT_LIMITS.max) return { visual: { id, kind: "stepper", params: { ...SORT_DEFAULT, algo } }, reset: true };
      return { visual: { id, kind: "stepper", params: { algo, array } }, reset: false };
    }
    case "stack-queue": {
      const structure = p.structure ?? SQ_DEFAULT.structure;
      const values = p.values ?? SQ_DEFAULT.values;
      return { visual: { id, kind: "stepper", params: { structure, values } }, reset: false };
    }
    default:
      return { visual: { id: id as VisualId, kind: "legacy" }, reset: false };
  }
}

// ----------------------------------------------------------------------------------------------- parsing

export type PresentParse = { ok: true; action: PresentAction; notes: string[] } | { ok: false; reason: string };

/**
 * Models fill a flat tool shape: {kind, view, id, params} with nulls for what does not apply. Keep only the
 * fields that belong to the kind, then validate strictly. Extra or wrong fields are a rejection, not a guess.
 */
export function parsePresent(raw: unknown): PresentParse {
  if (raw === null || raw === undefined) return { ok: false, reason: "none" };
  if (typeof raw !== "object" || Array.isArray(raw)) return { ok: false, reason: "not-an-object" };
  const r = raw as Record<string, unknown>;
  const clean = (v: unknown) => (v === null || v === undefined || v === "" ? undefined : v);
  const kind = r.kind;
  const shaped: Record<string, unknown> = { kind };
  const forbidden = ["view", "id", "params"].filter((k) => clean(r[k]) !== undefined);
  const wanted: Record<string, string[]> = { workspace: ["view"], visual: ["id", "params"], video: ["id"], image: ["id"], code_example: ["id"], close: [] };
  if (typeof kind !== "string" || !(kind in wanted)) return { ok: false, reason: "unknown-kind" };
  for (const k of wanted[kind]) if (clean(r[k]) !== undefined) shaped[k] = r[k];
  if (forbidden.some((k) => !wanted[kind].includes(k))) return { ok: false, reason: "unexpected-field" };
  if (Object.keys(r).some((k) => !["kind", "view", "id", "params"].includes(k))) return { ok: false, reason: "unexpected-field" };

  const notes: string[] = [];
  // A bad parameter should not cost the learner the demonstration: show the default one instead.
  if (kind === "visual" && shaped.params !== undefined) {
    const pr = visualParamsSchema.safeParse(shaped.params);
    if (pr.success) shaped.params = pr.data;
    else {
      delete shaped.params;
      notes.push("params-dropped");
    }
  }
  const parsed = presentActionSchema.safeParse(shaped);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const action = parsed.data;
  if (action.kind === "visual") {
    const { visual, reset } = resolveVisual(action.id, action.params);
    if (reset) notes.push("params-reset");
    // Keep only what the model gave and this demonstration uses. Defaults are filled in when it is drawn.
    const kept = reset || visual.kind === "legacy" || !action.params ? undefined : pick(action.params, PARAM_KEYS[action.id]);
    if (kept && Object.keys(kept).length) (action as { params?: VisualParams }).params = kept;
    else delete (action as { params?: VisualParams }).params;
  }
  if (action.kind === "video" || action.kind === "image") {
    if (!getAvailableResource(action.id, action.kind)) return { ok: false, reason: "unknown-resource" };
  }
  if (action.kind === "code_example" && !getCodeExample(action.id)) return { ok: false, reason: "unknown-example" };
  return { ok: true, action, notes };
}

/** Which parameters each demonstration understands. */
const PARAM_KEYS: Partial<Record<VisualId, (keyof VisualParams)[]>> = {
  "binary-search": ["array", "target"],
  "hash-map": ["keys", "lookup"],
  "linked-list": ["values", "op", "value"],
  recursion: ["fn", "n"],
  sorting: ["algo", "array"],
  "stack-queue": ["structure", "values"],
};
function pick(p: VisualParams, keys: (keyof VisualParams)[] = []): VisualParams {
  return Object.fromEntries(keys.filter((k) => p[k] !== undefined).map((k) => [k, p[k]])) as VisualParams;
}

/** Re-check an action that came from outside this module (a response, a saved session). */
export const isPresentAction = (x: unknown): x is PresentAction => parsePresent(x).ok;

/** What the chat button says. Built from the registries, never from model text. */
export function describePresent(a: PresentAction): string {
  switch (a.kind) {
    case "workspace":
      return a.view === "whiteboard" ? "Open the whiteboard" : "Back to your code";
    case "visual":
      return isVisualId(a.id) ? VISUALS[a.id].title : "Demonstration";
    case "video":
      return getAvailableResource(a.id, "video")?.title ?? "Video";
    case "image":
      return getAvailableResource(a.id, "image")?.title ?? "Illustration";
    case "code_example":
      return getCodeExample(a.id)?.title ?? "Code example";
    case "close":
      return "Close";
  }
}
