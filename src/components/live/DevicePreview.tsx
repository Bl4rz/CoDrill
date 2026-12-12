"use client";

import { useEffect, useRef } from "react";
import type { MediaDevicesApi } from "@/lib/live/useMediaDevices";
import { BetterVoice } from "@/components/interview/VoiceControls";
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon } from "./icons";
import { VoicePrivacy } from "./VoicePrivacy";

/**
 * Optional check of the microphone and camera before joining. Both are off until the person presses
 * the button. The camera is only shown back to them; nothing is recorded, uploaded or sent to the AI.
 */
export function DevicePreview({ media }: { media: MediaDevicesApi }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.srcObject = media.videoStream;
    if (media.videoStream) void el.play().catch(() => {});
  }, [media.videoStream]);

  const micOn = media.mic.state === "on";
  const camOn = media.cam.state === "on";
  return (
    <section aria-label="Check your devices" className="pixel-panel flex flex-col gap-4 p-5">
      <div>
        <h2 className="pixel-heading text-lg">Check your devices</h2>
        <p className="mt-1 text-sm text-mute">Optional. Both stay off until you turn them on, and you can run the whole interview in text.</p>
      </div>

      <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden border-[3px] border-line bg-shade">
        {camOn ? (
          <video ref={video} muted playsInline autoPlay className="h-full w-full -scale-x-100 object-cover" aria-label="Your camera preview, visible only to you" />
        ) : (
          <div className="flex flex-col items-center gap-1 text-mute">
            <VideoOffIcon size={32} />
            <span className="text-sm">{media.cam.state === "requesting" ? "Waiting for permission..." : "Camera is off"}</span>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={media.toggleCam}
            aria-pressed={camOn}
            disabled={media.cam.state === "requesting"}
            className={`inline-flex min-h-11 items-center gap-2 border-[3px] px-3 text-sm font-medium ${camOn ? "border-green-d text-green" : "border-line hover:border-amber"} disabled:opacity-50`}
          >
            {camOn ? <VideoIcon size={18} /> : <VideoOffIcon size={18} />} {camOn ? "Turn camera off" : "Turn camera on"}
          </button>
          <button
            type="button"
            onClick={media.toggleMic}
            aria-pressed={micOn}
            disabled={media.mic.state === "requesting"}
            className={`inline-flex min-h-11 items-center gap-2 border-[3px] px-3 text-sm font-medium ${micOn ? "border-green-d text-green" : "border-line hover:border-amber"} disabled:opacity-50`}
          >
            {micOn ? <MicIcon size={18} /> : <MicOffIcon size={18} />} {micOn ? "Turn microphone off" : "Turn microphone on"}
          </button>
        </div>

        {micOn && (
          <div>
            <p className="mb-1 text-xs text-mute" id="mic-level-label">
              Say something. The bar should move.
            </p>
            <div className="h-3 w-full bg-ink-3" role="meter" aria-labelledby="mic-level-label" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(media.level * 100)}>
              <div className="h-full bg-green" style={{ width: `${Math.round(media.level * 100)}%` }} />
            </div>
          </div>
        )}

        {media.cam.state === "failed" && media.cam.message && (
          <p role="alert" className="border-[3px] border-red p-2 text-sm">
            {media.cam.message}
          </p>
        )}
        {media.mic.state === "failed" && media.mic.message && (
          <p role="alert" className="border-[3px] border-red p-2 text-sm">
            {media.mic.message}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t-[3px] border-line pt-3">
        <h3 className="font-display text-xs font-bold uppercase tracking-widest text-amber">Interviewer voice</h3>
        <p className="text-xs leading-relaxed text-mute">
          The default voice is fine. If your computer can run it, <b className="text-paper">Better voice</b> is a more human-sounding open-source voice that runs on your own device (one-time download, about 330 MB).
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <BetterVoice />
        </div>
      </div>

      <VoicePrivacy compact />
    </section>
  );
}
