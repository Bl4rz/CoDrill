"use client";

import type { ReactNode } from "react";
import {
  CaptionsIcon,
  EndIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  MicIcon,
  MicOffIcon,
  ShareIcon,
  SpeakerIcon,
  SpeakerOffIcon,
  VideoIcon,
  VideoOffIcon,
} from "./icons";

function Btn({
  icon,
  label,
  onClick,
  pressed,
  tone = "default",
  disabled,
  title,
  badge,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  pressed?: boolean;
  tone?: "default" | "danger" | "good";
  disabled?: boolean;
  title?: string;
  badge?: string;
}) {
  const color =
    tone === "danger"
      ? "border-red bg-red text-ink hover:bg-red-l"
      : pressed === false
        ? "border-line bg-ink-3 text-paper hover:border-amber"
        : pressed
          ? "border-green-d bg-ink-3 text-green hover:border-green"
          : "border-line bg-ink-3 text-paper hover:border-amber";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      title={title ?? label}
      className={`relative flex min-h-12 min-w-11 flex-col items-center justify-center gap-0.5 border-[3px] px-2 py-1 text-[11px] sm:px-2.5 font-medium leading-none disabled:cursor-not-allowed disabled:opacity-50 sm:min-w-[4.25rem] ${color}`}
    >
      {icon}
      <span className="max-sm:sr-only">{label}</span>
      {badge && <span className="absolute -right-1 -top-1 bg-amber px-1 text-[10px] font-bold text-ink">{badge}</span>}
    </button>
  );
}

export interface ControlBarProps {
  micOn: boolean;
  camOn: boolean;
  micWaiting: boolean;
  camWaiting: boolean;
  sharing: boolean;
  captions: boolean;
  voiceOn: boolean;
  fullscreen: { supported: boolean; active: boolean };
  ended: boolean;
  onMic: () => void;
  onCam: () => void;
  onShare: () => void;
  onCaptions: () => void;
  onVoiceMenu: () => void;
  voiceMenuOpen: boolean;
  onFullscreen: () => void;
  onEnd: () => void;
}

export function ControlBar(p: ControlBarProps) {
  return (
    <nav aria-label="Interview controls" className="flex flex-wrap items-center justify-center gap-1.5 border-t-[3px] border-line bg-ink px-2 py-2 sm:gap-2 sm:px-3">
      <Btn icon={p.micOn ? <MicIcon /> : <MicOffIcon />} label={p.micWaiting ? "Waiting..." : p.micOn ? "Mute" : "Unmute"} pressed={p.micOn} onClick={p.onMic} title={p.micOn ? "Mute your microphone. Anything you had not finished saying is not sent." : "Turn your microphone on"} disabled={p.ended} />
      <Btn icon={p.camOn ? <VideoIcon /> : <VideoOffIcon />} label={p.camWaiting ? "Waiting..." : p.camOn ? "Stop video" : "Start video"} pressed={p.camOn} onClick={p.onCam} title={p.camOn ? "Turn your camera off" : "Turn your camera on. It is only shown to you."} disabled={p.ended} />
      <Btn
        icon={<ShareIcon />}
        label={p.sharing ? "Sharing" : "Share workspace"}
        pressed={p.sharing}
        onClick={p.onShare}
        title={p.sharing ? "Stop sharing your code editor with the interviewer" : "Let the interviewer see your code editor and run results (not your screen)"}
        disabled={p.ended}
      />
      <Btn icon={<CaptionsIcon />} label="Captions" pressed={p.captions} onClick={p.onCaptions} />
      <Btn icon={p.voiceOn ? <SpeakerIcon /> : <SpeakerOffIcon />} label="Voice" pressed={p.voiceMenuOpen} onClick={p.onVoiceMenu} title="Interviewer voice settings" />
      {p.fullscreen.supported && (
        <Btn icon={p.fullscreen.active ? <ExitFullscreenIcon /> : <FullscreenIcon />} label={p.fullscreen.active ? "Exit full screen" : "Full screen"} onClick={p.onFullscreen} />
      )}
      <Btn icon={<EndIcon />} label="End" tone="danger" onClick={p.onEnd} disabled={p.ended} title="End the interview" />
    </nav>
  );
}
