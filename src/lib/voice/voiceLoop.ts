// A thin, restartable holder around a TurnController. React may mount, unmount and mount a component again
// (it does so on purpose in development), and a disposed controller cannot be revived, so the holder makes
// a fresh controller each time it is attached and disposes it when detached. Everything the screen calls goes through here.
import { TurnController, type VoiceView } from "./turnController";
import type { SttEvents, SttProvider, VoiceMode } from "./types";

/** What the loop calls out to. They change as the screen changes, so the screen re-sets them after each render. */
export interface LoopHandlers {
  submit(text: string): void;
  cancelSpeech(): void;
  silenceMs(): number;
}

export const DETACHED_VIEW: VoiceView = {
  phase: "idle",
  mode: "push",
  micOn: false,
  talking: false,
  interim: "",
  pending: "",
  speaking: false,
  available: true,
  unavailableReason: null,
  notice: null,
};

export class VoiceLoop {
  private c: TurnController | null = null;
  private unsub: (() => void) | null = null;
  private view: VoiceView = DETACHED_VIEW;
  private listeners = new Set<() => void>();

  private handlers: LoopHandlers = { submit: () => {}, cancelSpeech: () => {}, silenceMs: () => 2000 };

  constructor(private createStt: (events: SttEvents) => SttProvider) {}

  setHandlers(h: LoopHandlers) {
    this.handlers = h;
  }

  attach(recognitionSupported: boolean) {
    this.detach();
    const c = new TurnController({
      createStt: this.createStt,
      submit: (t) => this.handlers.submit(t),
      cancelSpeech: () => this.handlers.cancelSpeech(),
      silenceMs: () => this.handlers.silenceMs(),
    });
    this.c = c;
    this.unsub = c.subscribe(() => this.pull());
    c.setSupported(recognitionSupported);
    this.pull();
  }

  /** The interview is over or the page is going away: stop listening, forget unsent speech, ignore everything after. */
  detach() {
    this.unsub?.();
    this.unsub = null;
    this.c?.dispose();
    this.c = null;
    this.view = DETACHED_VIEW;
    this.listeners.forEach((l) => l());
  }

  get attached() {
    return this.c !== null;
  }

  private pull() {
    if (!this.c) return;
    this.view = this.c.getView();
    this.listeners.forEach((l) => l());
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  };
  getView = () => this.view;

  setMic = (on: boolean) => this.c?.setMic(on);
  setMode = (m: VoiceMode) => this.c?.setMode(m);
  pressTalk = () => this.c?.pressTalk();
  releaseTalk = () => this.c?.releaseTalk();
  /** True if the interviewer was speaking and has been cut off. */
  interrupt = () => this.c?.interrupt() ?? false;
  typed = () => this.c?.typed();
  deviceLost = () => this.c?.deviceLost();
  dismissNotice = () => this.c?.dismissNotice();
  ttsStarted = () => this.c?.ttsStarted();
  ttsEnded = () => this.c?.ttsEnded();
  interviewerLine = (text: string, willSpeak: boolean) => this.c?.interviewerLine(text, willSpeak);
  candidateBusy = () => this.c?.candidateBusy() ?? false;
}
