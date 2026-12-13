"use client";

import { useState, type ReactNode } from "react";
import {
  binarySearchSteps,
  bracketSteps,
  hashMapSteps,
  linkedListSteps,
  recursionSteps,
  sortSteps,
  stackQueueSteps,
  BRACKET_LABEL,
  BRACKET_SAMPLES,
  LIST_OPS,
  REC_FUNCTIONS,
  REC_LIMITS,
  SORT_ALGOS,
  SORT_NAME,
  SQ_STRUCTURES,
  type ListOp,
  type RecFn,
  type SortAlgo,
  type SQStructure,
} from "@/lib/live/present/steps";
import type { ResolvedVisual } from "@/lib/live/present/actions";
import { StepPlayer } from "./StepPlayer";
import { BinarySearchView, BracketsView, HashMapView, LinearStructureView, LinkedListView, RecursionView, SortingView } from "./Views";

const sel = "min-h-10 border-[3px] border-line bg-ink px-2 text-sm hover:border-amber";
const OP_LABEL: Record<ListOp, string> = { traverse: "Find a value", "insert-head": "Add at the front", delete: "Remove a value", reverse: "Reverse the list" };
const FN_LABEL: Record<RecFn, string> = { factorial: "Factorial", fibonacci: "Fibonacci" };

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-mute">{label}</span>
      {children}
    </label>
  );
}

type Stepper = Extract<ResolvedVisual, { kind: "stepper" }>;

/** One interactive demonstration. The learner can change the example with the few controls it offers; every option is fixed here. */
export function StepVisual({ visual }: { visual: Stepper }) {
  switch (visual.id) {
    case "binary-search":
      return <BinaryBody initial={visual.params} />;
    case "hash-map":
      return <HashBody initial={visual.params} />;
    case "linked-list":
      return <ListBody initial={visual.params} />;
    case "recursion":
      return <RecBody initial={visual.params} />;
    case "sorting":
      return <SortBody initial={visual.params} />;
    case "stack-queue":
      return <StackQueueBody initial={visual.params} />;
  }
}

function BinaryBody({ initial }: { initial: Extract<Stepper, { id: "binary-search" }>["params"] }) {
  const [target, setTarget] = useState(initial.target);
  const sorted = [...new Set(initial.array)].sort((a, b) => a - b);
  const missing = (sorted.at(-1) ?? 0) + 1;
  const options = [...sorted.map((n) => ({ n, label: String(n) })), { n: missing, label: `${missing} (not in the list)` }];
  const value = options.some((o) => o.n === target) ? target : (options[0]?.n ?? 0);
  const steps = binarySearchSteps({ array: initial.array, target: value });
  return (
    <StepPlayer
      key={value}
      steps={steps}
      label="Binary search demonstration"
      render={(v) => <BinarySearchView v={v} />}
      footer={
        <Field label="Look for">
          <select className={sel} value={value} onChange={(e) => setTarget(Number(e.target.value))}>
            {options.map((o) => (
              <option key={o.n} value={o.n}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
      }
    />
  );
}

function HashBody({ initial }: { initial: Extract<Stepper, { id: "hash-map" }>["params"] }) {
  const [lookup, setLookup] = useState(initial.lookup);
  const keys = [...new Set(initial.keys)];
  const options = [...keys, "zzz"];
  const value = options.includes(lookup) ? lookup : (options[0] ?? "zzz");
  return (
    <StepPlayer
      key={value}
      steps={hashMapSteps({ keys, lookup: value })}
      label="Hash map demonstration"
      render={(v) => <HashMapView v={v} />}
      footer={
        <Field label="Look up">
          <select className={sel} value={value} onChange={(e) => setLookup(e.target.value)}>
            {options.map((k) => (
              <option key={k} value={k}>
                {k === "zzz" ? "zzz (not in the map)" : k}
              </option>
            ))}
          </select>
        </Field>
      }
    />
  );
}

function ListBody({ initial }: { initial: Extract<Stepper, { id: "linked-list" }>["params"] }) {
  const [op, setOp] = useState<ListOp>(initial.op);
  const [value, setValue] = useState(initial.value);
  const choices = op === "insert-head" ? [7, 42, 99] : [...new Set([...initial.values, 99])];
  const v = choices.includes(value) ? value : choices[0];
  return (
    <StepPlayer
      key={`${op}-${v}`}
      steps={linkedListSteps({ values: initial.values, op, value: v })}
      label="Linked list demonstration"
      render={(view) => <LinkedListView v={view} />}
      footer={
        <div className="flex flex-wrap gap-3">
          <Field label="Show">
            <select className={sel} value={op} onChange={(e) => setOp(e.target.value as ListOp)}>
              {LIST_OPS.map((o) => (
                <option key={o} value={o}>
                  {OP_LABEL[o]}
                </option>
              ))}
            </select>
          </Field>
          {op !== "reverse" && (
            <Field label="Value">
              <select className={sel} value={v} onChange={(e) => setValue(Number(e.target.value))}>
                {choices.map((c) => (
                  <option key={c} value={c}>
                    {c}
                    {op !== "insert-head" && !initial.values.includes(c) ? " (not in the list)" : ""}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
      }
    />
  );
}

function RecBody({ initial }: { initial: Extract<Stepper, { id: "recursion" }>["params"] }) {
  const [fn, setFn] = useState<RecFn>(initial.fn);
  const [n, setN] = useState(initial.n);
  const { min, max } = REC_LIMITS[fn];
  const nn = Math.max(min, Math.min(max, n));
  return (
    <StepPlayer
      key={`${fn}-${nn}`}
      steps={recursionSteps({ fn, n: nn })}
      label="Recursion demonstration"
      render={(view) => <RecursionView v={view} />}
      footer={
        <div className="flex flex-wrap gap-3">
          <Field label="Function">
            <select className={sel} value={fn} onChange={(e) => setFn(e.target.value as RecFn)}>
              {REC_FUNCTIONS.map((f) => (
                <option key={f} value={f}>
                  {FN_LABEL[f]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="n">
            <select className={sel} value={nn} onChange={(e) => setN(Number(e.target.value))}>
              {Array.from({ length: max - min + 1 }, (_, k) => min + k).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
        </div>
      }
    />
  );
}

const LIST_CHOICES = ["example", "in-order", "reversed"] as const;
type ListChoice = (typeof LIST_CHOICES)[number];
const LIST_CHOICE_LABEL: Record<ListChoice, string> = { example: "A jumbled list", "in-order": "Already in order", reversed: "In reverse order" };
const SQ_LABEL: Record<SQStructure, string> = { stack: "Stack", queue: "Queue", brackets: "Matching brackets" };

function SortBody({ initial }: { initial: Extract<Stepper, { id: "sorting" }>["params"] }) {
  const [algo, setAlgo] = useState<SortAlgo>(initial.algo);
  const [choice, setChoice] = useState<ListChoice>("example");
  const asc = [...initial.array].sort((a, b) => a - b);
  const array = choice === "in-order" ? asc : choice === "reversed" ? [...asc].reverse() : initial.array;
  return (
    <StepPlayer
      key={`${algo}-${choice}`}
      steps={sortSteps({ algo, array })}
      label="Sorting demonstration"
      render={(v) => <SortingView v={v} />}
      footer={
        <div className="flex flex-wrap gap-3">
          <Field label="Method">
            <select className={sel} value={algo} onChange={(e) => setAlgo(e.target.value as SortAlgo)}>
              {SORT_ALGOS.map((a) => (
                <option key={a} value={a}>
                  {SORT_NAME[a]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="List">
            <select className={sel} value={choice} onChange={(e) => setChoice(e.target.value as ListChoice)}>
              {LIST_CHOICES.map((c) => (
                <option key={c} value={c}>
                  {LIST_CHOICE_LABEL[c]}
                </option>
              ))}
            </select>
          </Field>
        </div>
      }
    />
  );
}

function StackQueueBody({ initial }: { initial: Extract<Stepper, { id: "stack-queue" }>["params"] }) {
  const [structure, setStructure] = useState<SQStructure>(initial.structure);
  const [text, setText] = useState<(typeof BRACKET_SAMPLES)[number]>(BRACKET_SAMPLES[0]);
  const controls = (
    <div className="flex flex-wrap gap-3">
      <Field label="Show">
        <select className={sel} value={structure} onChange={(e) => setStructure(e.target.value as SQStructure)}>
          {SQ_STRUCTURES.map((s) => (
            <option key={s} value={s}>
              {SQ_LABEL[s]}
            </option>
          ))}
        </select>
      </Field>
      {structure === "brackets" && (
        <Field label="Text">
          <select className={sel} value={text} onChange={(e) => setText(e.target.value as (typeof BRACKET_SAMPLES)[number])}>
            {BRACKET_SAMPLES.map((t) => (
              <option key={t} value={t}>
                {BRACKET_LABEL[t]}
              </option>
            ))}
          </select>
        </Field>
      )}
    </div>
  );
  if (structure === "brackets") {
    return <StepPlayer key={`b-${text}`} steps={bracketSteps(text)} label="Matching brackets demonstration" render={(v) => <BracketsView v={v} />} footer={controls} />;
  }
  return <StepPlayer key={structure} steps={stackQueueSteps({ structure, values: initial.values })} label={`${SQ_LABEL[structure]} demonstration`} render={(v) => <LinearStructureView v={v} />} footer={controls} />;
}
