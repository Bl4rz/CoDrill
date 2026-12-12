"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import type { Stroke } from "@/lib/live/types";
import { PALETTE } from "@/lib/palette";
import { EraserIcon, PenIcon, TrashIcon, UndoIcon } from "./icons";

// Strokes are stored on a fixed 1000 x 625 board, so they keep their shape at any window size.
const BOARD_W = 1000;
const BOARD_H = 625;
const COLORS = [
  { name: "Cream", value: PALETTE.paper },
  { name: "Mint", value: PALETTE.green },
  { name: "Amber", value: PALETTE.amber },
  { name: "Red", value: PALETTE.red },
];
const WIDTHS = [3, 6, 12];

function paint(ctx: CanvasRenderingContext2D, strokes: Stroke[], scale: number) {
  ctx.clearRect(0, 0, BOARD_W * scale, BOARD_H * scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of strokes) {
    if (s.points.length === 0) continue;
    ctx.globalCompositeOperation = s.erase ? "destination-out" : "source-over";
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = s.width * scale;
    if (s.points.length === 1) {
      ctx.beginPath();
      ctx.arc(s.points[0][0] * scale, s.points[0][1] * scale, (s.width * scale) / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(s.points[0][0] * scale, s.points[0][1] * scale);
    for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i][0] * scale, s.points[i][1] * scale);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "source-over";
}

/**
 * A freehand whiteboard: pen, eraser, four colors, three widths, undo and clear. The drawing is saved
 * with the interview so a reload keeps it. The AI interviewer cannot see it (no image is ever sent),
 * so the board says so and asks the candidate to explain a diagram out loud or in chat.
 */
export function Whiteboard({ strokes, onChange, readOnly }: { strokes: Stroke[]; onChange: (s: Stroke[]) => void; readOnly: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef<Stroke | null>(null);
  const history = useRef<Stroke[][]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [tool, setTool] = useState<"pen" | "eraser">("pen");
  const [color, setColor] = useState<string>(COLORS[0].value);
  const [width, setWidth] = useState(WIDTHS[0]);
  const [box, setBox] = useState({ w: 0, h: 0 });

  // Fit a 16:10 board inside whatever space the panel has.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      const w = Math.max(0, Math.min(cw, ch * (BOARD_W / BOARD_H)));
      setBox({ w: Math.floor(w), h: Math.floor(w * (BOARD_H / BOARD_W)) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const redraw = useCallback(
    (list: Stroke[]) => {
      const c = canvas.current;
      if (!c || box.w === 0) return;
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.round(box.w * dpr);
      c.height = Math.round(box.h * dpr);
      const ctx = c.getContext("2d");
      if (ctx) paint(ctx, list, (box.w * dpr) / BOARD_W);
    },
    [box],
  );

  useEffect(() => redraw(strokes), [strokes, redraw]);

  const point = (e: PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * BOARD_W), Math.round(((e.clientY - r.top) / r.height) * BOARD_H)];
  };

  const down = (e: PointerEvent) => {
    if (readOnly || e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    current.current = { color, width: tool === "eraser" ? width * 3 : width, points: [point(e)], erase: tool === "eraser" };
    redraw([...strokes, current.current]);
  };
  const move = (e: PointerEvent) => {
    const s = current.current;
    if (!s) return;
    s.points.push(point(e));
    redraw([...strokes, s]);
  };
  const up = () => {
    const s = current.current;
    current.current = null;
    if (!s) return;
    history.current.push(strokes);
    if (history.current.length > 30) history.current.shift();
    setCanUndo(true);
    onChange([...strokes, s]);
  };

  const undo = () => {
    const prev = history.current.pop();
    setCanUndo(history.current.length > 0);
    if (prev) onChange(prev);
  };
  const clear = () => {
    if (strokes.length === 0) return;
    history.current.push(strokes);
    setCanUndo(true);
    onChange([]);
  };

  const btn = "inline-flex min-h-9 min-w-9 items-center justify-center gap-1 border-2 px-2 text-sm";
  return (
    <section aria-label="Whiteboard" className="flex h-full min-h-0 flex-col bg-ink-2">
      <div className="flex flex-wrap items-center gap-2 border-b-[3px] border-line bg-ink-3 px-3 py-2">
        <button type="button" aria-pressed={tool === "pen"} onClick={() => setTool("pen")} className={`${btn} ${tool === "pen" ? "border-amber text-amber" : "border-line hover:border-amber"}`} title="Pen">
          <PenIcon size={16} /> <span className="max-sm:sr-only">Pen</span>
        </button>
        <button type="button" aria-pressed={tool === "eraser"} onClick={() => setTool("eraser")} className={`${btn} ${tool === "eraser" ? "border-amber text-amber" : "border-line hover:border-amber"}`} title="Eraser">
          <EraserIcon size={16} /> <span className="max-sm:sr-only">Eraser</span>
        </button>
        <span className="mx-1 h-6 w-px bg-line" aria-hidden="true" />
        {COLORS.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-label={`${c.name} ink`}
            aria-pressed={color === c.value && tool === "pen"}
            onClick={() => {
              setColor(c.value);
              setTool("pen");
            }}
            className={`h-7 w-7 border-2 ${color === c.value && tool === "pen" ? "border-paper" : "border-line"}`}
            style={{ background: c.value }}
          />
        ))}
        <span className="mx-1 h-6 w-px bg-line" aria-hidden="true" />
        {WIDTHS.map((w) => (
          <button key={w} type="button" aria-label={`Line width ${w}`} aria-pressed={width === w} onClick={() => setWidth(w)} className={`${btn} ${width === w ? "border-amber" : "border-line hover:border-amber"}`}>
            <span className="block rounded-full bg-paper" style={{ width: w + 2, height: w + 2 }} />
          </button>
        ))}
        <span className="ml-auto flex gap-2">
          <button type="button" onClick={undo} disabled={readOnly || !canUndo} className={`${btn} border-line hover:border-amber disabled:opacity-40`} title="Undo">
            <UndoIcon size={16} /> <span className="max-sm:sr-only">Undo</span>
          </button>
          <button type="button" onClick={clear} disabled={readOnly || strokes.length === 0} className={`${btn} border-line hover:border-red disabled:opacity-40`} title="Clear the board">
            <TrashIcon size={16} /> <span className="max-sm:sr-only">Clear</span>
          </button>
        </span>
      </div>
      <div ref={wrap} className="relative flex min-h-0 flex-1 items-center justify-center p-2">
        <canvas
          ref={canvas}
          aria-label="Drawing area. Draw with a mouse, finger or pen."
          role="img"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          style={{ width: box.w, height: box.h, touchAction: "none" }}
          className="border-[3px] border-line bg-shade"
        />
      </div>
      <p className="border-t-[3px] border-line px-3 py-1.5 text-xs text-mute">
        The interviewer can&apos;t see the whiteboard. Describe your diagram out loud or in chat. Your drawing is saved in this browser only.
      </p>
    </section>
  );
}
