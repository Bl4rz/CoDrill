"use client";

import { useEffect, useRef } from "react";
import { Mascot, type Expression } from "@/components/pixel/Mascot";
import { MicIcon, MicOffIcon, VideoOffIcon } from "./icons";
import type { DeviceStatus } from "@/lib/live/useMediaDevices";

export type InterviewerState = "idle" | "listening" | "thinking" | "speaking";

const STATE_TEXT: Record<InterviewerState, string> = {
  idle: "Ready",
  listening: "Listening",
  thinking: "Thinking...",
  speaking: "Speaking",
};

const BARS = 28;
// A fixed pattern of bar heights so the waveform looks the same on every render.
const HEIGHTS = Array.from({ length: BARS }, (_, i) => 28 + Math.round(Math.abs(Math.sin(i * 1.7) * 0.6 + Math.sin(i * 0.5) * 0.4) * 72));

/**
 * The AI interviewer's tile. It is a drawn character, not video of a person, and says "AI". The bars
 * move only while the interviewer voice is actually playing; they are an indicator, not a measurement
 * of the audio itself (voices come from different engines).
 */
export function InterviewerTile({ state, expression, compact = false, onInterrupt }: { state: InterviewerState; expression: Expression; compact?: boolean; onInterrupt?: () => void }) {
  const speaking = state === "speaking";
  return (
    <div
      className={`relative flex w-full flex-col items-center justify-center overflow-hidden border-[3px] border-line bg-ink-3 ${compact ? "h-[112px]" : "aspect-video min-h-[150px]"}`}
      role="group"
      aria-label="AI interviewer"
    >
      {speaking && onInterrupt && (
        <button
          type="button"
          onClick={onInterrupt}
          className="absolute left-2 top-2 z-10 inline-flex min-h-9 items-center border-[3px] border-red bg-ink px-2 text-xs font-bold text-red hover:bg-red hover:text-ink"
          aria-label="Interrupt the interviewer"
          title="Stop the interviewer talking"
        >
          Stop talking
        </button>
      )}
      <div className={speaking ? "ring-pulse" : undefined}>
        <Mascot crop="head" expression={expression} k={compact ? 2 : 3} title="Codrill AI interviewer" />
      </div>
      <div className={`flex items-center gap-[3px] ${compact ? "mb-5 mt-1 h-5" : "mt-2 h-8"}`} aria-hidden="true">
        {HEIGHTS.map((h, i) => (
          <span
            key={i}
            className={`w-[4px] bg-green ${speaking ? "live-wave" : ""}`}
            style={{ height: speaking ? `${h * 0.3}px` : "3px", animationDelay: `${(i % 7) * -0.13}s`, ["--h" as string]: `${h * 0.3}px` }}
          />
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-ink/80 px-2 py-1 text-xs">
        <span className="font-medium">
          Codrill Interviewer <span className="ml-1 bg-amber px-1 font-display text-[10px] font-bold text-ink">AI</span>
        </span>
        <span className={speaking ? "text-green" : "text-mute"} role="status">
          {STATE_TEXT[state]}
        </span>
      </div>
    </div>
  );
}

/** The candidate's own tile. The camera is shown back to them only: it is never recorded or uploaded. */
export function SelfTile({ stream, cam, mic, level, status, compact = false }: { stream: MediaStream | null; cam: DeviceStatus; mic: DeviceStatus; level: number; status?: "listening" | "hearing" | null; compact?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.srcObject = stream;
    if (stream) void el.play().catch(() => {});
  }, [stream]);
  const camOn = cam.state === "on" && !!stream;
  const micOn = mic.state === "on";
  return (
    <div className={`relative flex w-full items-center justify-center overflow-hidden border-[3px] border-line bg-ink-3 ${compact ? "h-[64px]" : "aspect-video min-h-[110px]"}`} role="group" aria-label="You">
      {camOn ? (
        <video ref={video} muted playsInline autoPlay className="h-full w-full -scale-x-100 object-cover" aria-label="Your camera preview, visible only to you" />
      ) : (
        <div className="flex flex-col items-center gap-1 text-mute">
          <VideoOffIcon size={compact ? 18 : 28} />
          <span className="text-xs max-sm:sr-only">{cam.state === "requesting" ? "Starting camera..." : "Camera off"}</span>
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-ink/80 px-2 py-1 text-xs">
        <span className="font-medium">
          You
          {status && (
            <>
              <span aria-hidden="true" className={`ml-1.5 inline-block size-2 bg-green align-middle ${status === "hearing" ? "animate-pulse" : ""}`} />
              <span className="sr-only" role="status">
                {status === "hearing" ? "Hearing you" : "Listening"}
              </span>
            </>
          )}
        </span>
        <span className="flex items-center gap-1.5">
          {micOn && (
            <span className="flex h-3 w-10 items-end bg-ink" aria-hidden="true">
              <span className="block h-full bg-green" style={{ width: `${Math.round(level * 100)}%` }} />
            </span>
          )}
          <span className={micOn ? "text-green" : "text-red"} title={micOn ? "Microphone on" : "Microphone off"}>
            {micOn ? <MicIcon size={14} /> : <MicOffIcon size={14} />}
            <span className="sr-only">{micOn ? "Microphone on" : "Microphone off"}</span>
          </span>
        </span>
      </div>
    </div>
  );
}

export interface CaptionLine {
  speaker: "interviewer" | "you";
  text: string;
  interim?: boolean;
}

/** Live captions: what the interviewer is saying, or what the browser heard the candidate say. */
export function Captions({ line }: { line: CaptionLine | null }) {
  return (
    <div className="min-h-[2.5rem] border-[3px] border-line bg-shade px-3 py-1.5 text-sm leading-snug" role="status" aria-live="polite" aria-label="Live captions">
      {line ? (
        <p className={line.interim ? "text-mute" : "text-paper"}>
          <b className={line.speaker === "interviewer" ? "text-green" : "text-amber"}>{line.speaker === "interviewer" ? "Interviewer: " : "You: "}</b>
          {line.text}
        </p>
      ) : (
        <p className="text-mute">Captions will appear here.</p>
      )}
    </div>
  );
}
