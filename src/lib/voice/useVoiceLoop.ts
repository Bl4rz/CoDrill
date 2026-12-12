"use client";

// Connects the voice loop to the screen: the recognizer, the interviewer's voice, the microphone switch and the
// person's preferences. The rules themselves live in turnController.ts.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { InterviewerVoice } from "@/lib/useInterviewerVoice";
import { setVoicePrefs, useVoicePrefs } from "./prefs";
import { pickProvider, sttSupported } from "./stt";
import { detectVoiceSupportInBrowser, type VoiceSupport } from "./support";
import { VoiceLoop } from "./voiceLoop";

let cachedSupport: VoiceSupport | null = null;
const serverSupport: VoiceSupport = { recognition: false, continuousReliable: false, continuousReason: null, synthesis: false };
const getSupport = () => (cachedSupport ??= detectVoiceSupportInBrowser());
const noopSubscribe = () => () => {};

export interface VoiceLoopArgs {
  micOn: boolean;
  /** The microphone was unplugged or taken away */
  micLost: boolean;
  /** The interview is over: stop everything */
  ended: boolean;
  /** How long a pause means "I'm done", in hands-free mode */
  silenceMs: number;
  voice: InterviewerVoice;
  /** A finished spoken answer */
  onAnswer: (text: string) => void;
}

export function useVoiceLoop({ micOn, micLost, ended, silenceMs, voice, onAnswer }: VoiceLoopArgs) {
  const support = useSyncExternalStore(noopSubscribe, getSupport, () => serverSupport);
  const prefs = useVoicePrefs();

  const [loop] = useState(() => new VoiceLoop((events) => pickProvider("browser")(events, { lang: "en-US" })));
  // The loop calls back into things that change on every render, so it is given fresh handlers after each one.
  const voiceRef = useRef(voice);
  useEffect(() => {
    voiceRef.current = voice;
    loop.setHandlers({ submit: onAnswer, cancelSpeech: () => voice.tts.cancel(), silenceMs: () => silenceMs });
  });
  const view = useSyncExternalStore(loop.subscribe, loop.getView, loop.getView);

  // Attach on mount, detach on unmount or when the interview ends.
  useEffect(() => {
    if (ended) return;
    loop.attach(sttSupported("browser"));
    return () => loop.detach();
  }, [loop, ended]);

  // Hands-free is only honoured where it is dependable. Anywhere else it quietly stays push-to-talk.
  const mode = prefs.mode === "continuous" && support.continuousReliable ? "continuous" : "push";
  useEffect(() => {
    loop.setMode(mode);
  }, [loop, mode, ended]);

  useEffect(() => {
    loop.setMic(micOn);
  }, [loop, micOn, ended]);

  useEffect(() => {
    if (micLost) loop.deviceLost();
  }, [loop, micLost]);

  // Tell the loop when the interviewer's voice really starts and stops.
  const speaking = voice.tts.isSpeaking;
  const wasSpeaking = useRef(false);
  useEffect(() => {
    if (speaking && !wasSpeaking.current) loop.ttsStarted();
    else if (!speaking && wasSpeaking.current) loop.ttsEnded();
    wasSpeaking.current = speaking;
  }, [loop, speaking, ended]);

  /** Say a line. If the candidate is in the middle of an answer, the interviewer does not talk over them; the line stays in the chat. */
  const say = useCallback(
    (text: string) => {
      const v = voiceRef.current;
      const willSpeak = v.voiceOn && v.tts.isSupported && !loop.candidateBusy();
      loop.interviewerLine(text, willSpeak);
      v.say(text, { silent: !willSpeak });
    },
    [loop],
  );

  const interrupt = useCallback(() => {
    // If the loop does not think anything is being said, still make sure the audio is stopped.
    if (!loop.interrupt()) voiceRef.current.tts.cancel();
  }, [loop]);

  return {
    view,
    support,
    mode,
    speed: prefs.speed,
    say,
    interrupt,
    typed: loop.typed,
    pressTalk: loop.pressTalk,
    releaseTalk: loop.releaseTalk,
    dismissNotice: loop.dismissNotice,
    setMode: (m: "push" | "continuous") => setVoicePrefs({ mode: m }),
    setSpeed: (n: number) => setVoicePrefs({ speed: n }),
  };
}

export type VoiceLoopApi = ReturnType<typeof useVoiceLoop>;
