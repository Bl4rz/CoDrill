"use client";

import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

/**
 * Two panes with a draggable divider. Works with a mouse, touch or pen (pointer events) and from the
 * keyboard (focus the divider, then arrow keys; Home/End jump to the limits; double-click resets).
 * `first` is the share of the space the first pane gets, as a percentage.
 */
export function SplitPane({
  direction,
  initial = 50,
  min = 15,
  max = 85,
  a,
  b,
  label,
  className = "",
}: {
  direction: "row" | "column";
  initial?: number;
  min?: number;
  max?: number;
  a: ReactNode;
  b: ReactNode;
  /** Names the divider for screen readers, e.g. "Resize problem panel" */
  label: string;
  className?: string;
}) {
  const [first, setFirst] = useState(initial);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const horizontal = direction === "row";
  const clamp = useCallback((n: number) => Math.min(max, Math.max(min, n)), [min, max]);

  const move = (e: PointerEvent) => {
    if (!dragging.current || !box.current) return;
    const rect = box.current.getBoundingClientRect();
    const total = horizontal ? rect.width : rect.height;
    if (total <= 0) return;
    const pos = horizontal ? e.clientX - rect.left : e.clientY - rect.top;
    setFirst(clamp((pos / total) * 100));
  };

  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 3;
    const dec = horizontal ? "ArrowLeft" : "ArrowUp";
    const inc = horizontal ? "ArrowRight" : "ArrowDown";
    if (e.key === dec) setFirst((f) => clamp(f - step));
    else if (e.key === inc) setFirst((f) => clamp(f + step));
    else if (e.key === "Home") setFirst(min);
    else if (e.key === "End") setFirst(max);
    else return;
    e.preventDefault();
  };

  return (
    <div ref={box} className={`flex min-h-0 min-w-0 ${horizontal ? "flex-row" : "flex-col"} ${className}`}>
      <div className="min-h-0 min-w-0 overflow-hidden" style={{ flex: `0 0 ${first}%` }}>
        {a}
      </div>
      <div
        role="separator"
        aria-orientation={horizontal ? "vertical" : "horizontal"}
        aria-label={label}
        aria-valuenow={Math.round(first)}
        aria-valuemin={min}
        aria-valuemax={max}
        tabIndex={0}
        onKeyDown={onKey}
        onDoubleClick={() => setFirst(initial)}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={move}
        onPointerUp={(e) => {
          dragging.current = false;
          e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
        className={`group relative z-10 shrink-0 touch-none bg-line/60 outline-none hover:bg-amber focus-visible:bg-amber ${
          horizontal ? "w-1.5 cursor-col-resize" : "h-1.5 cursor-row-resize"
        }`}
      >
        {/* a wider invisible hit area so the divider is easy to grab */}
        <span className={`absolute ${horizontal ? "-inset-x-2 inset-y-0" : "-inset-y-2 inset-x-0"}`} aria-hidden="true" />
      </div>
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden">{b}</div>
    </div>
  );
}
