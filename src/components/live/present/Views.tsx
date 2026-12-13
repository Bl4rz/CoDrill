"use client";

import type { BinaryView, HashView, ListView, RecView } from "@/lib/live/present/steps";
import { HASH_BUCKETS, REC_CODE } from "@/lib/live/present/steps";

// Pictures drawn from step data. All text comes from our own generators and fixed labels; React escapes it.
// Colors are the site's palette variables, so they follow the theme.
const C = { ink: "var(--ink)", ink2: "var(--ink-2)", ink3: "var(--ink-3)", line: "var(--line)", paper: "var(--paper)", mute: "var(--mute)", amber: "var(--amber)", green: "var(--green)", red: "var(--red)" };
const MONO = "ui-monospace, Menlo, Consolas, monospace";

// ------------------------------------------------------------------------------------------ binary search

export function BinarySearchView({ v }: { v: BinaryView }) {
  const n = v.arr.length;
  const w = Math.min(54, Math.floor(700 / n));
  const gap = 6;
  const width = n * (w + gap) + gap;
  const label = v.done
    ? v.found === null
      ? `The search ended. ${v.target} is not in the list.`
      : `The search ended. ${v.target} is at position ${v.found}.`
    : `Searching for ${v.target}. Positions ${v.lo} to ${v.hi} are still possible${v.mid !== null ? `. Checking position ${v.mid}, which holds ${v.arr[v.mid]}` : ""}.`;
  return (
    <svg viewBox={`0 0 ${width} 112`} className="block h-auto w-full" role="img" aria-label={label}>
      {v.arr.map((val, i) => {
        const x = gap + i * (w + gap);
        const inRange = i >= v.lo && i <= v.hi;
        const isMid = i === v.mid;
        const isFound = v.found === i;
        const fill = isFound ? C.green : isMid ? C.amber : inRange ? C.ink2 : C.ink;
        const stroke = isFound ? C.green : isMid ? C.amber : inRange ? C.line : C.ink3;
        const text = isFound || isMid ? C.ink : inRange ? C.paper : C.ink3;
        const marks = [!v.done && i === v.lo && inRange ? "lo" : null, !v.done && i === v.hi && inRange ? "hi" : null, isMid && !isFound ? "mid" : null].filter(Boolean).join(" ");
        return (
          <g key={i}>
            <text x={x + w / 2} y={22} textAnchor="middle" fontSize={13} fontFamily={MONO} fill={C.amber}>
              {marks}
            </text>
            <rect x={x} y={30} width={w} height={44} fill={fill} stroke={stroke} strokeWidth={3} />
            <text x={x + w / 2} y={58} textAnchor="middle" fontSize={w < 40 ? 13 : 17} fontFamily={MONO} fill={text}>
              {val}
            </text>
            <text x={x + w / 2} y={94} textAnchor="middle" fontSize={11} fontFamily={MONO} fill={C.mute}>
              {i}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------------------------------------- hash map

export function HashMapView({ v }: { v: HashView }) {
  const rowH = 34;
  const label = `A hash map with ${HASH_BUCKETS} buckets. ${v.buckets
    .map((b, i) => (b.length ? `Bucket ${i} holds ${b.map((e) => e.key).join(", ")}.` : ""))
    .filter(Boolean)
    .join(" ")}`;
  return (
    <svg viewBox={`0 0 560 ${HASH_BUCKETS * rowH + 40}`} className="block h-auto w-full" role="img" aria-label={label}>
      <text x={8} y={22} fontSize={14} fontFamily={MONO} fill={C.mute}>
        {v.key ? `key in hand: ` : "buckets"}
      </text>
      {v.key && (
        <g>
          <rect x={132} y={6} width={Math.max(56, v.key.length * 12 + 20)} height={24} fill={C.ink2} stroke={C.amber} strokeWidth={3} />
          <text x={132 + Math.max(56, v.key.length * 12 + 20) / 2} y={23} textAnchor="middle" fontSize={14} fontFamily={MONO} fill={C.paper}>
            {v.key}
          </text>
        </g>
      )}
      {v.buckets.map((chain, b) => {
        const y = 40 + b * rowH;
        const active = v.active === b;
        return (
          <g key={b}>
            <rect x={8} y={y} width={52} height={rowH - 6} fill={active ? C.amber : C.ink2} stroke={active ? C.amber : C.line} strokeWidth={3} />
            <text x={34} y={y + 20} textAnchor="middle" fontSize={15} fontFamily={MONO} fill={active ? C.ink : C.paper}>
              {b}
            </text>
            {chain.length === 0 && (
              <text x={76} y={y + 20} fontSize={13} fontFamily={MONO} fill={C.ink3}>
                empty
              </text>
            )}
            {chain.map((e, k) => {
              const x = 76 + k * 118;
              const cmp = v.comparing === e.key && active;
              const found = cmp && v.result === "found";
              return (
                <g key={e.key}>
                  {k > 0 && <line x1={x - 18} y1={y + 12} x2={x} y2={y + 12} stroke={C.line} strokeWidth={3} />}
                  <rect x={x} y={y} width={100} height={rowH - 6} fill={found ? C.green : cmp ? C.amber : C.ink2} stroke={found ? C.green : cmp ? C.amber : C.line} strokeWidth={3} />
                  <text x={x + 50} y={y + 20} textAnchor="middle" fontSize={13} fontFamily={MONO} fill={found || cmp ? C.ink : C.paper}>
                    {e.key} → {e.value}
                  </text>
                </g>
              );
            })}
            {active && v.result === "missing" && (
              <text x={76 + chain.length * 118} y={y + 20} fontSize={13} fontFamily={MONO} fill={C.red}>
                {chain.length ? "no match" : "nothing here"}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------------------------------------- linked list

export function LinkedListView({ v }: { v: ListView }) {
  const slot = 112;
  const nodeW = 78;
  const width = v.layout.length * slot + 60;
  const pos = (id: number) => v.layout.indexOf(id);
  const x0 = (id: number) => 24 + pos(id) * slot;
  // Names pointing at a node (head, prev, cur, next, new) go in one row above it, so arrows below never cross them.
  const labelsAt: Record<number, string[]> = {};
  const addLabel = (id: number | null | undefined, text: string) => {
    if (id === null || id === undefined) return;
    (labelsAt[id] ??= []).push(text);
  };
  addLabel(v.head, "head");
  addLabel(v.pointers.prev, "prev");
  addLabel(v.pointers.cur, "cur");
  addLabel(v.pointers.next, "next");
  addLabel(v.pointers.node, "new");
  const nonePointers = (["prev", "cur", "next"] as const).filter((k) => k in v.pointers && v.pointers[k] === null);
  const noneNames: string[] = [...(v.head === null ? ["head"] : []), ...nonePointers];
  const label = `A linked list${v.head === null ? " with no head" : ""}. ${v.layout.map((id) => String(v.values[id])).join(", ")}.`;
  const y = 70;
  return (
    <svg viewBox={`0 0 ${width} 230`} className="block h-auto w-full" role="img" aria-label={label}>
      <defs>
        <marker id="ll-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill={C.amber} />
        </marker>
      </defs>
      {v.layout.map((id) => {
        const x = x0(id);
        const gone = v.detached.includes(id);
        const hit = v.hit === id;
        const stroke = gone ? C.red : hit ? C.green : C.amber;
        const nxt = v.next[id];
        const from = x + nodeW - 14;
        return (
          <g key={id} opacity={gone ? 0.75 : 1}>
            {labelsAt[id] && (
              <text x={x + (nodeW - 28) / 2} y={y - 12} textAnchor="middle" fontSize={13} fontFamily={MONO} fill={C.green}>
                {labelsAt[id].join(" · ")}
              </text>
            )}
            <rect x={x} y={y} width={nodeW - 28} height={48} fill={hit ? C.green : C.ink2} stroke={stroke} strokeWidth={3} strokeDasharray={gone ? "6 4" : undefined} />
            <text x={x + (nodeW - 28) / 2} y={y + 31} textAnchor="middle" fontSize={19} fontFamily={MONO} fill={hit ? C.ink : C.paper}>
              {v.values[id]}
            </text>
            <rect x={x + nodeW - 28} y={y} width={28} height={48} fill={C.ink} stroke={stroke} strokeWidth={3} strokeDasharray={gone ? "6 4" : undefined} />
            <circle cx={from} cy={y + 24} r={4} fill={C.amber} />
            {nxt === null ? (
              <g>
                <line x1={from} y1={y + 24} x2={from} y2={y + 66} stroke={C.red} strokeWidth={3} />
                <text x={from} y={y + 82} textAnchor="middle" fontSize={12} fontFamily={MONO} fill={C.red}>
                  None
                </text>
              </g>
            ) : pos(nxt) > pos(id) ? (
              <line x1={from} y1={y + 24} x2={x0(nxt) - 2} y2={y + 24} stroke={C.amber} strokeWidth={3} markerEnd="url(#ll-arrow)" />
            ) : (
              // A pointer that now goes backwards loops under the row, lower than anything else, and comes up into the node it points to.
              <path d={`M ${from} ${y + 48} C ${from} ${y + 150}, ${x0(nxt) + 24} ${y + 150}, ${x0(nxt) + 24} ${y + 54}`} fill="none" stroke={C.amber} strokeWidth={3} markerEnd="url(#ll-arrow)" />
            )}
          </g>
        );
      })}
      {noneNames.length > 0 && (
        <text x={24} y={222} fontSize={12} fontFamily={MONO} fill={C.mute}>
          {noneNames.map((k) => `${k} = None`).join("   ")}
        </text>
      )}
    </svg>
  );
}

// ---------------------------------------------------------------------------------------------- recursion

export function RecursionView({ v }: { v: RecView }) {
  const code = REC_CODE[v.fn];
  const frames = [...v.stack].reverse(); // top of the stack first
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <p className="mb-1 text-xs font-bold uppercase tracking-widest text-mute">Call stack (newest on top)</p>
        <ol className="flex min-h-[9rem] flex-col justify-end gap-1 border-[3px] border-line bg-ink-2 p-2" aria-label="Call stack">
          {frames.length === 0 && <li className="py-6 text-center text-sm text-mute">empty</li>}
          {frames.map((f, k) => (
            <li
              key={`${f.label}-${frames.length - k}`}
              className={`flex items-center justify-between border-[3px] px-2 py-1 font-mono text-sm ${
                f.state === "returned" ? "border-green bg-green text-ink" : f.state === "running" ? "border-amber bg-amber text-ink" : "border-line bg-ink text-paper"
              }`}
            >
              <span>{f.label}</span>
              <span className="text-xs">{f.state === "returned" ? `returns ${f.returns}` : f.state === "waiting" ? "waiting" : "running"}</span>
            </li>
          ))}
        </ol>
        <p className="mt-1 font-mono text-xs text-mute">calls so far: {v.calls}</p>
      </div>
      <div>
        <p className="mb-1 text-xs font-bold uppercase tracking-widest text-mute">The code</p>
        <pre className="border-[3px] border-line bg-ink p-2 font-mono text-sm leading-6" aria-label="Code being run">
          {code.map((ln, k) => (
            <span key={k} className={`block whitespace-pre px-1 ${k === v.line ? "bg-amber text-ink" : "text-paper"}`}>
              {ln}
            </span>
          ))}
        </pre>
      </div>
    </div>
  );
}
