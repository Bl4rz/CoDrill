// The browser's own speech recognizer (Web Speech API), wrapped as an SttProvider. Where the audio goes
// depends on the browser: Chrome and Edge send it to their vendor's recognition service, Safari to Apple's.
// Codrill never receives or stores the audio; it only receives the text this produces.
import type { SttError, SttErrorCode, SttEvents, SttOptions, SttProvider } from "./types";

type Ctor = new () => SpeechRecognition;

export function recognitionCtor(win: Window | undefined = typeof window === "undefined" ? undefined : window): Ctor | null {
  if (!win) return null;
  return ((win as unknown as { SpeechRecognition?: Ctor }).SpeechRecognition ?? (win as unknown as { webkitSpeechRecognition?: Ctor }).webkitSpeechRecognition) ?? null;
}

export function mapRecognitionError(code: string): SttErrorCode {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "not-allowed";
    case "audio-capture":
      return "no-device";
    case "network":
      return "network";
    case "no-speech":
      return "no-speech";
    case "aborted":
      return "aborted";
    case "language-not-supported":
    case "bad-grammar":
      return "unsupported";
    default:
      return "unknown";
  }
}

export function createBrowserStt(events: SttEvents, options: SttOptions, ctor: Ctor | null = recognitionCtor()): SttProvider {
  let rec: SpeechRecognition | null = null;
  let disposed = false;
  let listening = false;
  /** Each start() is a new run; result indexes restart at 0 every run, so ids include the run number. */
  let run = 0;
  const emitted = new Set<string>();

  const build = (): SpeechRecognition | null => {
    if (!ctor) return null;
    const r = new ctor();
    r.continuous = true;
    r.interimResults = true;
    r.lang = options.lang;
    r.onstart = () => {
      if (disposed) return;
      listening = true;
      events.onStart();
    };
    r.onresult = (e: SpeechRecognitionEvent) => {
      if (disposed) return;
      let interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        const text = (res[0]?.transcript ?? "").trim();
        if (!text) continue;
        if (res.isFinal) {
          // Some browsers (Chrome on Android in particular) deliver the same finished result again.
          const id = `${run}:${i}`;
          if (!emitted.has(id)) {
            emitted.add(id);
            events.onFinal(text, id);
          }
        } else {
          interim = interim ? `${interim} ${text}` : text;
        }
      }
      events.onInterim(interim);
    };
    r.onerror = (e: SpeechRecognitionErrorEvent) => {
      if (disposed) return;
      const error: SttError = { code: mapRecognitionError(e.error), message: (e as { message?: string }).message };
      events.onError(error);
    };
    r.onend = () => {
      listening = false;
      if (disposed) return;
      events.onEnd();
    };
    return r;
  };

  return {
    id: "browser",
    start() {
      if (disposed || listening) return;
      rec ??= build();
      if (!rec) return events.onError({ code: "unsupported" });
      run += 1;
      try {
        rec.start();
      } catch {
        // start() throws if it is already running: that is the state we want.
      }
    },
    stop() {
      try {
        rec?.stop();
      } catch {
        /* already stopped */
      }
    },
    abort() {
      try {
        rec?.abort();
      } catch {
        /* already stopped */
      }
    },
    dispose() {
      disposed = true;
      if (rec) {
        rec.onstart = rec.onresult = rec.onerror = rec.onend = null;
        try {
          rec.abort();
        } catch {
          /* already stopped */
        }
      }
      rec = null;
    },
  };
}
