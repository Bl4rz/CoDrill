"use client";

import type { KeyboardEvent, PointerEvent } from "react";
import type { VoiceLoopApi } from "@/lib/voice/useVoiceLoop";
import { MicIcon, MicOffIcon } from "./icons";

const STATUS: Record<string, string> = {
  unsupported: "Voice isn't available in this browser",
  unavailable: "Voice input is off",
  muted: "Microphone is off",
  idle: "Ready",
  listening: "Listening...",
  hearing: "Hearing you...",
  speaking: "Interviewer is speaking",
};

/**
 * Talk to the interviewer. By default (hands-free, where the browser supports it) this is a mute switch, like a
 * call: unmuted, just talk and the interviewer answers when you pause; muted, it cannot hear you. A side button
 * sends what you said now, or stops the interviewer mid-sentence.
 *
 * In push-to-talk (a choice, and the fallback where hands-free is not dependable) you hold the button (or hold Space or Enter-tap while it is focused) and
 * release when you are done. A quick tap keeps listening on until you tap again, which is easier on touch screens
 * and for anyone who can't hold a key. Typing in the box below always works, with or without any of this.
 */
export function TalkBar({ loop, micOn, micWaiting, onEnableMic, disabled }: { loop: VoiceLoopApi; micOn: boolean; micWaiting: boolean; onEnableMic: () => void; disabled: boolean }) {
  const v = loop.view;
  const voiceBroken = v.phase === "unsupported" || v.phase === "unavailable";
  const handsFree = v.mode === "continuous";

  if (handsFree) {
    const waiting = micWaiting;
    const side = micOn && !voiceBroken && (v.speaking || v.pending);
    return (
      <div className="flex shrink-0 flex-col gap-1.5 border-t-[3px] border-line bg-ink-2 p-2" role="group" aria-label="Talk to the interviewer">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={micOn}
            disabled={disabled || waiting}
            onClick={onEnableMic}
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 border-[3px] px-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
              micOn ? "border-green bg-ink-3 text-green hover:bg-ink" : "border-amber bg-amber text-ink hover:bg-amber-l"
            }`}
          >
            {micOn ? <MicIcon size={18} /> : <MicOffIcon size={18} />}
            <span>{waiting ? "Waiting for permission..." : micOn ? "Mute" : "Unmute to talk"}</span>
          </button>
          {side && (
            <button type="button" onClick={loop.pressTalk} disabled={disabled} className="min-h-11 shrink-0 border-[3px] border-line bg-ink px-3 text-sm font-bold hover:border-amber disabled:opacity-50">
              {v.speaking ? "Interrupt" : "Send now"}
            </button>
          )}
        </div>
        <p className="flex items-center gap-1.5 text-xs text-mute" role="status" aria-live="polite" data-voice-phase={v.phase}>
          <span aria-hidden="true" className={`inline-block size-2.5 shrink-0 ${v.phase === "listening" ? "bg-green" : v.phase === "hearing" ? "animate-pulse bg-green" : v.phase === "speaking" ? "bg-amber" : "bg-line"}`} />
          <span>{!micOn ? "You are muted. The interviewer can't hear you." : voiceBroken ? STATUS[v.phase] : v.phase === "listening" ? "Unmuted. Just talk, and pause when you are done." : STATUS[v.phase]}</span>
        </p>
        {(v.notice || (v.unavailableReason && micOn)) && (
          <div role={v.notice?.kind === "error" || v.unavailableReason ? "alert" : "status"} className={`flex items-start justify-between gap-2 border-[3px] bg-ink px-2 py-1.5 text-xs ${v.notice?.kind === "error" || v.unavailableReason ? "border-red" : "border-line"}`}>
            <p>{v.notice?.text ?? v.unavailableReason}</p>
            {v.notice && (
              <button type="button" onClick={loop.dismissNotice} className="shrink-0 border-2 border-line px-1.5 py-0.5 hover:border-amber" aria-label="Dismiss message">
                OK
              </button>
            )}
          </div>
        )}
        {!micOn && !waiting && <p className="text-xs text-mute">Or just type below. It works the same.</p>}
      </div>
    );
  }

  let label: string;
  if (!micOn) label = micWaiting ? "Waiting for permission..." : "Turn on microphone to talk";
  else if (voiceBroken) label = "Voice unavailable. Type below";
  else if (v.speaking) label = "Interrupt and talk";
  else if (handsFree) label = v.pending ? "Send what I said" : "Listening. Just talk";
  else if (v.talking) label = "Release to send";
  else label = "Hold to talk";

  const idleHandsFree = handsFree && !v.speaking && !v.pending;
  const buttonDisabled = disabled || micWaiting || (micOn && voiceBroken) || (micOn && idleHandsFree);

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (!micOn || buttonDisabled) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    loop.pressTalk();
  };
  const up = () => {
    if (micOn) loop.releaseTalk();
  };
  const keyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (e.repeat || !micOn || buttonDisabled) return;
    if (e.key === "Enter") {
      // Enter is a tap: it turns listening on, and a second Enter finishes.
      loop.pressTalk();
      loop.releaseTalk();
    } else loop.pressTalk();
  };
  const keyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === " ") {
      e.preventDefault();
      if (micOn) loop.releaseTalk();
    }
  };

  const pressed = v.talking;
  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-t-[3px] border-line bg-ink-2 p-2" role="group" aria-label="Talk to the interviewer">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-pressed={micOn ? pressed : undefined}
          disabled={buttonDisabled && micOn ? true : disabled}
          onPointerDown={micOn ? down : undefined}
          onPointerUp={micOn ? up : undefined}
          onPointerCancel={micOn ? up : undefined}
          onKeyDown={micOn ? keyDown : undefined}
          onKeyUp={micOn ? keyUp : undefined}
          onContextMenu={(e) => e.preventDefault()}
          onClick={(e) => {
            if (!micOn) return onEnableMic();
            // A click with no pointer behind it comes from assistive technology: treat it as a tap.
            if (e.detail === 0 && !buttonDisabled) {
              loop.pressTalk();
              loop.releaseTalk();
            }
          }}
          style={{ touchAction: "none", WebkitUserSelect: "none", userSelect: "none" }}
          className={`inline-flex min-h-11 w-full flex-1 items-center justify-center gap-2 border-[3px] px-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
            pressed ? "border-green bg-green text-ink" : v.speaking ? "border-amber bg-ink-3 text-amber" : "border-amber bg-amber text-ink hover:bg-amber-l"
          }`}
        >
          {micOn ? <MicIcon size={18} /> : <MicOffIcon size={18} />}
          <span>{label}</span>
        </button>
      </div>

      {micOn && !voiceBroken && (
        <p className="flex items-center gap-1.5 text-xs text-mute" role="status" aria-live="polite" data-voice-phase={v.phase}>
          <span aria-hidden="true" className={`inline-block size-2.5 shrink-0 ${v.phase === "listening" ? "bg-green" : v.phase === "hearing" ? "animate-pulse bg-green" : v.phase === "speaking" ? "bg-amber" : "bg-line"}`} />
          <span>{STATUS[v.phase]}</span>
        </p>
      )}
      {(!micOn || voiceBroken) && (
        <p className="sr-only" role="status" aria-live="polite" data-voice-phase={v.phase}>
          {STATUS[v.phase]}
        </p>
      )}

      {(v.notice || (v.unavailableReason && micOn)) && (
        <div role={v.notice?.kind === "error" || v.unavailableReason ? "alert" : "status"} className={`flex items-start justify-between gap-2 border-[3px] bg-ink px-2 py-1.5 text-xs ${v.notice?.kind === "error" || v.unavailableReason ? "border-red" : "border-line"}`}>
          <p>{v.notice?.text ?? v.unavailableReason}</p>
          {v.notice && (
            <button type="button" onClick={loop.dismissNotice} className="shrink-0 border-2 border-line px-1.5 py-0.5 hover:border-amber" aria-label="Dismiss message">
              OK
            </button>
          )}
        </div>
      )}

      {!micOn && !micWaiting && <p className="text-xs text-mute">Or just type below. It works the same.</p>}
      {loop.mode === "push" && loop.support.recognition && !loop.support.continuousReliable && loop.support.continuousReason && (
        <p className="text-xs text-mute">{loop.support.continuousReason}</p>
      )}
    </div>
  );
}
