// The seam between "something that turns speech into text" and the interview. The interview only knows
// this interface, so the browser's built-in recognizer can be swapped for a streaming speech-to-text
// service (or a real-time voice service) by writing one more provider and registering it in `stt.ts`.

export type SttErrorCode = "not-allowed" | "no-device" | "network" | "unsupported" | "no-speech" | "aborted" | "unknown";

export interface SttError {
  code: SttErrorCode;
  message?: string;
}

/**
 * What a provider tells the interview. A provider streams: `onInterim` is the phrase still being
 * worked out (it changes and may be wrong), `onFinal` is a phrase the recognizer is finished with
 * (it will not change). Only finals may ever become part of an answer.
 */
export interface SttEvents {
  /** The recognizer is actually listening now. */
  onStart(): void;
  /** The current unfinished phrase, or "" when there is none. */
  onInterim(text: string): void;
  /** A finished phrase. `id` is unique per phrase, so a replayed event can be recognised as a duplicate. */
  onFinal(text: string, id: string): void;
  /** The session is over, whether stop() was called or the browser ended it on its own. */
  onEnd(): void;
  onError(error: SttError): void;
}

export interface SttProvider {
  readonly id: string;
  /** Begin listening. Calling it while already listening must be harmless. */
  start(): void;
  /** Stop listening but let any phrase already heard be finalised (onFinal, then onEnd). */
  stop(): void;
  /** Stop at once and throw away anything not yet final. */
  abort(): void;
  /** Release everything. After this the provider must emit nothing. */
  dispose(): void;
}

export interface SttOptions {
  lang: string;
}

export type SttFactory = (events: SttEvents, options: SttOptions) => SttProvider;

export type VoiceMode = "push" | "continuous";
