"use client";

import { useState, type ReactNode } from "react";
import { VISUALS, type VisualId } from "@/lib/live/engine/visuals";

// Fixed, interactive demonstrations the interviewer can offer in Learning mode. Each one is a small stepper or
// slider with no network and nothing from a model: the model can only name one from the list, never draw one.

const cell = (on: boolean, tone: "amber" | "green" | "red" | "line" = "amber") =>
  `inline-flex h-10 min-w-10 items-center justify-center border-[3px] px-2 font-mono text-base ${
    on ? (tone === "green" ? "border-green bg-green text-ink" : tone === "red" ? "border-red bg-red text-ink" : "border-amber bg-amber text-ink") : "border-line bg-ink text-paper"
  }`;

function Stepper({ steps, render }: { steps: number; render: (i: number) => { caption: string; body: ReactNode } }) {
  const [i, setI] = useState(0);
  const { caption, body } = render(i);
  return (
    <div className="flex flex-col gap-4">
      <div className="min-h-[7rem] border-[3px] border-line bg-ink p-3">{body}</div>
      <p className="min-h-[3rem] text-[0.9375rem]" role="status" aria-live="polite">
        <b className="text-amber">Step {i + 1} of {steps}.</b> {caption}
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} className="min-h-11 border-[3px] border-line px-4 font-medium hover:border-amber disabled:opacity-40">
          Back
        </button>
        <button type="button" onClick={() => setI(Math.min(steps - 1, i + 1))} disabled={i === steps - 1} className="min-h-11 border-[3px] border-amber bg-amber px-4 font-bold text-ink hover:bg-amber-l disabled:opacity-40">
          Next
        </button>
        <button type="button" onClick={() => setI(0)} className="min-h-11 border-[3px] border-line px-4 font-medium hover:border-amber">
          Start over
        </button>
      </div>
    </div>
  );
}

function Row({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2">
      {label && <span className="w-20 text-xs uppercase tracking-widest text-mute">{label}</span>}
      {children}
    </div>
  );
}

/** nums = [2, 7, 11, 15], target = 9: the hash map walk-through. */
function HashLookup() {
  const nums = [2, 7, 11, 15];
  const target = 9;
  const steps = [
    { i: -1, map: {} as Record<number, number>, text: `We want two numbers that add up to ${target}. The map starts empty: it will remember each number we have already passed, and where.` },
    { i: 0, map: {}, text: `Look at 2. We need ${target} - 2 = 7. Is 7 in the map? No. So remember 2 at index 0.`, store: [2, 0] as [number, number] },
    { i: 1, map: { 2: 0 }, text: `Look at 7. We need ${target} - 7 = 2. Is 2 in the map? Yes, at index 0. We are done: the answer is [0, 1].`, found: true },
  ];
  return (
    <Stepper
      steps={steps.length}
      render={(k) => {
        const s = steps[k];
        const map = k >= 2 ? { 2: 0 } : s.map;
        return {
          caption: s.text,
          body: (
            <>
              <Row label="list">
                {nums.map((n, idx) => (
                  <span key={idx} className={cell(idx === s.i, s.found && idx <= 1 ? "green" : "amber")}>
                    {n}
                  </span>
                ))}
              </Row>
              <Row label="map">
                {Object.entries(map).length === 0 ? <span className="text-mute">empty</span> : Object.entries(map).map(([v, ix]) => <span key={v} className={cell(false)}>{v} → {ix}</span>)}
                {s.store && k === 1 && <span className={cell(true)}>{s.store[0]} → {s.store[1]}</span>}
              </Row>
            </>
          ),
        };
      }}
    />
  );
}

/** "abcabcbb": a window that never repeats a character. */
function SlidingWindow() {
  const text = "abcabcbb";
  const states: { l: number; r: number; note: string }[] = [];
  const last: Record<string, number> = {};
  let l = 0;
  for (let r = 0; r < text.length; r++) {
    const ch = text[r];
    let note = `Add "${ch}" at position ${r}.`;
    if (ch in last && last[ch] >= l) {
      note = `"${ch}" is already in the window (at ${last[ch]}), so move the left edge to ${last[ch] + 1}, just past it. Then add it.`;
      l = last[ch] + 1;
    }
    last[ch] = r;
    states.push({ l, r, note });
  }
  return (
    <Stepper
      steps={states.length}
      render={(k) => {
        const s = states[k];
        const best = Math.max(0, ...states.slice(0, k + 1).map((x) => x.r - x.l + 1));
        return {
          caption: `${s.note} Window "${text.slice(s.l, s.r + 1)}" has length ${s.r - s.l + 1}. Best so far: ${best}.`,
          body: (
            <Row>
              {text.split("").map((c, idx) => (
                <span key={idx} className={cell(idx >= s.l && idx <= s.r, idx === s.r ? "green" : "amber")}>
                  {c}
                </span>
              ))}
            </Row>
          ),
        };
      }}
    />
  );
}

/** a = [1, 3, 5], b = [2, 4, 6]. */
function TwoPointerMerge() {
  const a = [1, 3, 5];
  const b = [2, 4, 6];
  const frames: { i: number; j: number; out: number[]; note: string }[] = [{ i: 0, j: 0, out: [], note: "Two pointers, one at the start of each list. Compare the two values they point at." }];
  let i = 0;
  let j = 0;
  const out: number[] = [];
  while (i < a.length && j < b.length) {
    if (a[i] <= b[j]) {
      out.push(a[i]);
      frames.push({ i: i + 1, j, out: [...out], note: `${a[i]} is smaller than or equal to ${b[j]}, so take ${a[i]} from the first list and move its pointer.` });
      i++;
    } else {
      out.push(b[j]);
      frames.push({ i, j: j + 1, out: [...out], note: `${b[j]} is smaller than ${a[i]}, so take ${b[j]} from the second list and move its pointer.` });
      j++;
    }
  }
  frames.push({ i, j, out: [...out, ...a.slice(i), ...b.slice(j)], note: "One list ran out. The rest of the other list is already sorted, so copy it over. This last step is the one people forget." });
  return (
    <Stepper
      steps={frames.length}
      render={(k) => {
        const f = frames[k];
        const done = k === frames.length - 1;
        return {
          caption: f.note,
          body: (
            <>
              <Row label="first">{a.map((n, x) => <span key={x} className={cell(x === f.i && !done)}>{n}</span>)}</Row>
              <Row label="second">{b.map((n, x) => <span key={x} className={cell(x === f.j && !done)}>{n}</span>)}</Row>
              <Row label="result">{f.out.length ? f.out.map((n, x) => <span key={x} className={cell(true, done && x >= out.length ? "green" : "line")}>{n}</span>) : <span className="text-mute">empty</span>}</Row>
            </>
          ),
        };
      }}
    />
  );
}

/** requests = [1, 2, 3, 11, 12, 13], limit 2, window 10. */
function QueueWindow() {
  const times = [1, 2, 3, 11, 12, 13];
  const limit = 2;
  const window = 10;
  const frames: { t: number; queue: number[]; allowed: boolean; note: string }[] = [];
  const q: number[] = [];
  for (const t of times) {
    const dropped: number[] = [];
    while (q.length && q[0] <= t - window) dropped.push(q.shift()!);
    const allowed = q.length < limit;
    if (allowed) q.push(t);
    frames.push({
      t,
      queue: [...q],
      allowed,
      note: `Request at time ${t}. ${dropped.length ? `Remove ${dropped.join(", ")} from the front: ${dropped.length > 1 ? "they are" : "it is"} older than ${window} seconds. ` : ""}${allowed ? `The queue has ${q.length - 1} allowed, under the limit of ${limit}, so it is allowed and joins the queue.` : `The queue already holds ${limit}, so it is rejected. A rejected request does not join the queue.`}`,
    });
  }
  return (
    <Stepper
      steps={frames.length}
      render={(k) => {
        const f = frames[k];
        return {
          caption: f.note,
          body: (
            <>
              <Row label="requests">{times.map((t, x) => <span key={x} className={cell(x === k, x === k ? (f.allowed ? "green" : "red") : "amber")}>{t}</span>)}</Row>
              <Row label="queue">{f.queue.length ? f.queue.map((t) => <span key={t} className={cell(true, "line")}>{t}</span>) : <span className="text-mute">empty</span>}</Row>
              <p className="text-sm text-mute">limit {limit} requests per {window} seconds</p>
            </>
          ),
        };
      }}
    />
  );
}

/** How n, n log n and n squared grow. */
function BigO() {
  const [n, setN] = useState(10);
  const rows = [
    { label: "n", ops: n, tone: "bg-green" },
    { label: "n log n", ops: Math.round(n * Math.log2(Math.max(2, n))), tone: "bg-amber" },
    { label: "n squared", ops: n * n, tone: "bg-red" },
  ];
  const max = Math.max(...rows.map((r) => r.ops));
  return (
    <div className="flex flex-col gap-4">
      <label className="text-sm">
        Input size n: <b className="font-mono text-amber">{n}</b>
        <input type="range" min={2} max={200} value={n} onChange={(e) => setN(Number(e.target.value))} className="mt-1 block w-full accent-amber" aria-label="Input size n" />
      </label>
      <div className="flex flex-col gap-3 border-[3px] border-line bg-ink p-3">
        {rows.map((r) => (
          <div key={r.label}>
            <div className="mb-1 flex justify-between text-sm">
              <span>{r.label}</span>
              <span className="font-mono text-mute">{r.ops.toLocaleString()} steps</span>
            </div>
            <div className="h-4 w-full bg-ink-3">
              <div className={`h-full ${r.tone}`} style={{ width: `${Math.max(1, (r.ops / max) * 100)}%` }} />
            </div>
          </div>
        ))}
      </div>
      <p className="text-sm text-mute" role="status">
        At n = {n}, a quadratic method does about {Math.round(n * n / Math.max(1, n)).toLocaleString()} times more work per item than a linear one. Double n and watch which bar more than doubles.
      </p>
    </div>
  );
}

/** How many windows of size k fit in a list of n. */
function OffByOne() {
  const [n, setN] = useState(5);
  const [k, setK] = useState(2);
  const kk = Math.min(k, n);
  const correct = n - kk + 1;
  const buggy = Math.max(0, n - kk);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 text-sm">
        <label>
          List length n: <b className="font-mono text-amber">{n}</b>
          <input type="range" min={2} max={8} value={n} onChange={(e) => setN(Number(e.target.value))} className="block w-full accent-amber" aria-label="List length n" />
        </label>
        <label>
          Window size k: <b className="font-mono text-amber">{kk}</b>
          <input type="range" min={1} max={n} value={kk} onChange={(e) => setK(Number(e.target.value))} className="block w-full accent-amber" aria-label="Window size k" />
        </label>
      </div>
      <div className="flex flex-col gap-1 border-[3px] border-line bg-ink p-3">
        {Array.from({ length: correct }, (_, w) => (
          <div key={w} className="flex gap-1">
            {Array.from({ length: n }, (_, x) => (
              <span key={x} className={cell(x >= w && x < w + kk, w >= buggy ? "red" : "amber")} style={{ height: 24, minWidth: 24, padding: 0 }} />
            ))}
            <span className="ml-2 text-xs text-mute">{w >= buggy ? "missed by range(n - k)" : `window ${w + 1}`}</span>
          </div>
        ))}
      </div>
      <p className="text-sm" role="status">
        There are <b className="text-green">n - k + 1 = {correct}</b> windows. <code className="font-mono">range(n - k)</code> only visits <b className="text-red">{buggy}</b>, so it misses the last one.
      </p>
    </div>
  );
}

const COMPONENTS: Record<VisualId, () => ReactNode> = {
  "hash-lookup": HashLookup,
  "sliding-window": SlidingWindow,
  "two-pointer-merge": TwoPointerMerge,
  "queue-window": QueueWindow,
  "big-o": BigO,
  "off-by-one": OffByOne,
};

/** One demonstration, full panel with a title and a close button. */
export function VisualPanel({ id, onClose }: { id: VisualId; onClose: () => void }) {
  const Body = COMPONENTS[id];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/90 p-4" role="dialog" aria-modal="true" aria-labelledby="visual-title">
      <div className="pixel-panel flex max-h-[90dvh] w-full max-w-xl flex-col gap-4 overflow-y-auto p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="visual-title" className="pixel-heading text-xl">
              {VISUALS[id].title}
            </h2>
            <p className="text-sm text-mute">{VISUALS[id].blurb}</p>
          </div>
          <button type="button" onClick={onClose} className="min-h-11 shrink-0 border-[3px] border-line px-3 font-medium hover:border-amber" autoFocus>
            Close
          </button>
        </div>
        <Body />
      </div>
    </div>
  );
}
