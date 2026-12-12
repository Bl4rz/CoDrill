// Which speech-to-text provider to use. Today there is one, the browser's own. To add a streaming
// service (an API that takes microphone audio over a WebSocket and returns interim and final text) or a
// real-time voice service, write a function with the SttFactory signature in its own file, add it here
// and return it from `pickProvider`. Nothing else in the interview needs to change: it only sees the
// SttProvider interface in ./types. Audio would then go to that service, so the privacy notice in
// VoicePrivacy.tsx must be updated to say so before one is switched on.
import { createBrowserStt, recognitionCtor } from "./browserStt";
import type { SttFactory } from "./types";

export type SttProviderId = "browser";

export function sttSupported(id: SttProviderId = "browser"): boolean {
  if (id === "browser") return recognitionCtor() !== null;
  return false;
}

export function pickProvider(id: SttProviderId = "browser"): SttFactory {
  void id; // one provider today
  return (events, options) => createBrowserStt(events, options);
}
