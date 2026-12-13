"use client";

import { VoiceControls } from "@/components/interview/VoiceControls";
import { MAX_SPEED, MIN_SPEED } from "@/lib/voice/prefs";
import type { VoiceLoopApi } from "@/lib/voice/useVoiceLoop";
import type { InterviewerVoice } from "@/lib/useInterviewerVoice";
import { VoicePrivacy } from "./VoicePrivacy";

/** Voice settings: how you talk, how fast the interviewer speaks, which voice, and what happens to your data. */
export function VoicePanel({ loop, voice }: { loop: VoiceLoopApi; voice: InterviewerVoice }) {
  const { support } = loop;
  const handsFree = loop.mode === "continuous";
  return (
    <div className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-display text-xs font-bold uppercase tracking-widest text-amber">How you talk</legend>
        <label className={`flex items-start gap-2 text-sm ${support.continuousReliable ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}>
          <input
            type="radio"
            name="voice-mode"
            checked={handsFree}
            disabled={!support.continuousReliable}
            onChange={() => loop.setMode("continuous")}
            className="mt-1 size-4 accent-amber"
          />
          <span>
            <b>Hands-free</b> <span className="text-mute">(recommended). Unmute and just talk, like a call. The interviewer answers when you pause and never talks over you. Mute and it can&apos;t hear you. Headphones work best: the microphone is ignored while the interviewer speaks, so use Interrupt to cut in.</span>
            {!support.continuousReliable && support.continuousReason && <span className="mt-0.5 block text-xs text-mute">{support.continuousReason}</span>}
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2 text-sm">
          <input type="radio" name="voice-mode" checked={!handsFree} onChange={() => loop.setMode("push")} className="mt-1 size-4 accent-amber" />
          <span>
            <b>Push-to-talk</b> <span className="text-mute">Hold the button, or tap it to start and tap again to finish. Nothing is sent until you finish, and the microphone is only listening while you talk. Use it if hands-free picks up background noise.</span>
          </span>
        </label>
      </fieldset>

      <div className="flex flex-col gap-1">
        <label htmlFor="voice-speed" className="font-display text-xs font-bold uppercase tracking-widest text-amber">
          Interviewer speaking speed: <span className="text-paper">{loop.speed.toFixed(2).replace(/0$/, "")}x</span>
        </label>
        <input
          id="voice-speed"
          type="range"
          min={MIN_SPEED}
          max={MAX_SPEED}
          step={0.05}
          value={loop.speed}
          onChange={(e) => loop.setSpeed(Number(e.target.value))}
          aria-valuetext={`${loop.speed} times normal speed`}
          className="w-full accent-amber"
        />
        <div className="flex justify-between text-xs text-mute">
          <span>Slower</span>
          <span>Normal</span>
          <span>Faster</span>
        </div>
        <p className="text-xs text-mute">Applies to the next thing the interviewer says. Use Preview voice below to hear it.</p>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="font-display text-xs font-bold uppercase tracking-widest text-amber">Interviewer voice</h3>
        <VoiceControls voice={voice} />
        <p className="text-xs text-mute">
          <b className="text-paper">Want it to sound more human?</b> Choose <b>Better voice</b>: an open-source voice that runs on your device and is a lot less robotic. It is a one-time download of about 330 MB and needs a recent computer with a graphics chip.
        </p>
      </div>

      <details className="border-t-[3px] border-line pt-3">
        <summary className="cursor-pointer font-display text-xs font-bold uppercase tracking-widest hover:text-amber">What happens to your voice and camera</summary>
        <div className="mt-3">
          <VoicePrivacy />
        </div>
      </details>
    </div>
  );
}
