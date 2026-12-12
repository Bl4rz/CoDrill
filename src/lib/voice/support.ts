// What this browser can do for voice. Pure, so it can be tested with made-up user agents.

export interface VoiceSupport {
  /** The browser has a speech recognizer we can use */
  recognition: boolean;
  /** Hands-free turn-taking is dependable here. Elsewhere it is hidden, because a recognizer that cuts out or repeats itself makes it worse than push-to-talk. */
  continuousReliable: boolean;
  /** Why hands-free is not offered, in words for the person */
  continuousReason: string | null;
  /** The browser has its own speech synthesis */
  synthesis: boolean;
}

interface Env {
  userAgent: string;
  hasRecognition: boolean;
  hasSynthesis: boolean;
  touch: boolean;
}

export function detectVoiceSupport(env: Env): VoiceSupport {
  const ua = env.userAgent;
  const chromium = /Chrome\//.test(ua) || /Edg\//.test(ua);
  const opera = /OPR\/|Opera/.test(ua);
  const mobile = /Android|iPhone|iPad|iPod|Mobile/.test(ua) || (env.touch && /Macintosh/.test(ua));
  let continuousReason: string | null = null;
  if (!env.hasRecognition) continuousReason = "This browser can't turn speech into text.";
  else if (opera) continuousReason = "Hands-free is only offered in Chrome and Edge. Opera's speech recognition is unreliable.";
  else if (mobile) continuousReason = "Hands-free is only offered on desktop Chrome and Edge. Phone browsers repeat and cut off speech, so use push-to-talk.";
  else if (!chromium) continuousReason = "Hands-free is only offered in Chrome and Edge, where speech recognition keeps listening reliably. Use push-to-talk.";
  return {
    recognition: env.hasRecognition,
    continuousReliable: continuousReason === null,
    continuousReason,
    synthesis: env.hasSynthesis,
  };
}

export function detectVoiceSupportInBrowser(): VoiceSupport {
  if (typeof window === "undefined") return { recognition: false, continuousReliable: false, continuousReason: null, synthesis: false };
  return detectVoiceSupport({
    userAgent: navigator.userAgent,
    hasRecognition: !!(window.SpeechRecognition || window.webkitSpeechRecognition),
    hasSynthesis: "speechSynthesis" in window,
    touch: navigator.maxTouchPoints > 1,
  });
}
