// Who is talking, and when an answer is really finished. This is the heart of the voice loop. It has no
// React and no browser calls in it: it is told what happened (a phrase was heard, the interviewer started
// speaking, a key was pressed) and tells the outside what to do (start or stop listening, stop the
// interviewer's voice, send an answer). That makes every rule below testable with a fake clock.
//
// The rules it keeps:
//  - Half-duplex. The microphone is not listened to while the interviewer speaks, nor for a moment after,
//    and anything that sounds like the interviewer's own words just after it stops is dropped. This is how it
//    avoids "transcribing itself" without needing echo cancellation to be perfect.
//  - Only finished phrases become an answer. An unfinished phrase is shown as a caption and is never sent,
//    except when the person explicitly ends a push-to-talk turn (they have said they are done).
//  - A pause in the middle of a thought is not the end of it. In hands-free mode the wait before sending
//    depends on the phase of the interview and gets longer if the last word is "and", "so", "because"...
//  - The same phrase heard twice is one phrase.
//  - Errors never trap the person: when voice cannot work the interview carries on by typing.
import { isEcho, isMeaningful, looksIncomplete, mergeFinal, norm } from "./utterance";
import type { SttError, SttEvents, SttProvider, VoiceMode } from "./types";

export type VoicePhase = "unsupported" | "unavailable" | "muted" | "idle" | "listening" | "hearing" | "speaking";

export interface Notice {
  id: number;
  kind: "info" | "error";
  text: string;
}

export interface VoiceView {
  phase: VoicePhase;
  mode: VoiceMode;
  micOn: boolean;
  /** Push-to-talk is held down, or has been latched on by a tap */
  talking: boolean;
  /** What the recognizer is hearing right now, not finished */
  interim: string;
  /** Finished phrases that have not been sent yet */
  pending: string;
  speaking: boolean;
  /** Voice input can work right now. When false the interview continues by typing. */
  available: boolean;
  unavailableReason: string | null;
  notice: Notice | null;
}

export interface TurnDeps {
  /** Make the speech-to-text provider. Called lazily, so nothing touches the microphone until it is needed. */
  createStt(events: SttEvents): SttProvider;
  /** A finished answer, ready to send to the interviewer */
  submit(text: string): void;
  /** Stop the interviewer's voice at once */
  cancelSpeech(): void;
  /** How long a pause in hands-free mode means "I'm done". Depends on the phase of the interview. */
  silenceMs(): number;
}

export const TAIL_MS = 700; // after the interviewer stops, keep the microphone closed this long
export const ECHO_WINDOW_MS = 3500; // and for this long, drop anything that repeats the interviewer's words
export const TAP_MS = 300; // a press shorter than this is a tap, which latches push-to-talk on
export const LATCH_IDLE_MS = 15_000; // a latched push-to-talk with no speech this long ends itself
export const FLUSH_MS = 1200; // how long after release to wait for the recognizer's last phrase
export const SPEAK_FAILSAFE_MS = 8000; // if speech was expected but never started, stop waiting for it
const MAX_RESTARTS = 6; // recognizer restarts allowed in RESTART_WINDOW_MS with nothing heard
const RESTART_WINDOW_MS = 10_000;

const MSG = {
  blocked: "Your browser is blocking the microphone for speech. Allow it from the lock icon next to the address bar, then turn the microphone on again.",
  noDevice: "No microphone was found. Plug one in and turn the microphone on again.",
  network: "Speech recognition can't reach its service right now.",
  operaNetwork: "Voice input isn't working in this browser. Try Chrome or Edge, or use push-to-talk with typing.",
  unsupported: "This browser can't turn speech into text.",
  unstable: "Voice input keeps stopping on this device.",
  unknown: "Voice input hit a problem.",
  typing: "You can keep going by typing in the chat.",
};

export class TurnController {
  private listeners = new Set<() => void>();
  private view: VoiceView;
  private stt: SttProvider | null = null;

  private disposed = false;
  private supported = true;
  private available = true;
  private reason: string | null = null;
  private mode: VoiceMode = "push";
  private micOn = false;

  private running = false; // the recognizer is (or is about to be) listening
  private holding = false;
  private latched = false;
  private flushing = false;
  private discardUntilEnd = false;
  private pressAt = 0;

  private pending = "";
  private interim = "";
  private lastActivity = 0;
  private interimWaits = 0;
  private seen = new Set<string>();
  private lines: string[] = [];

  private speakingNow = false;
  private speakingExpected = false;
  private tailUntil = 0;
  private echoUntil = 0;

  private restarts: number[] = [];
  private heardSinceStart = false;
  private networkErrors = 0;
  private unknownErrors = 0;
  private notice: Notice | null = null;
  private noticeSeq = 0;

  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private latchTimer: ReturnType<typeof setTimeout> | null = null;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private tailTimer: ReturnType<typeof setTimeout> | null = null;
  private failsafeTimer: ReturnType<typeof setTimeout> | null = null;
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private deps: TurnDeps) {
    this.view = this.compute();
  }

  // ---------------------------------------------------------------- reading state
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getView = () => this.view;

  /** True while the person is in the middle of saying something. The interviewer should not talk over that. */
  candidateBusy(): boolean {
    return this.holding || this.latched || this.interim !== "" || this.pending !== "";
  }

  private get speaking() {
    return this.speakingNow || this.speakingExpected;
  }

  private compute(): VoiceView {
    let phase: VoicePhase;
    if (!this.supported) phase = "unsupported";
    else if (!this.available) phase = "unavailable";
    else if (!this.micOn) phase = "muted";
    else if (this.speaking) phase = "speaking";
    else if (this.interim || this.pending) phase = "hearing";
    else if (this.running && (this.mode === "continuous" || this.holding || this.latched)) phase = "listening";
    else phase = "idle";
    return {
      phase,
      mode: this.mode,
      micOn: this.micOn,
      talking: this.holding || this.latched,
      interim: this.interim,
      pending: this.pending,
      speaking: this.speaking,
      available: this.available && this.supported,
      unavailableReason: this.supported ? this.reason : this.reason ?? MSG.unsupported,
      notice: this.notice,
    };
  }

  private publish() {
    if (this.disposed) return;
    const next = this.compute();
    const a = this.view;
    const same =
      a.phase === next.phase && a.mode === next.mode && a.micOn === next.micOn && a.talking === next.talking && a.interim === next.interim && a.pending === next.pending &&
      a.speaking === next.speaking && a.available === next.available && a.unavailableReason === next.unavailableReason && a.notice === next.notice;
    if (same) return;
    this.view = next;
    this.listeners.forEach((l) => l());
  }

  private notify(kind: Notice["kind"], text: string) {
    this.notice = { id: ++this.noticeSeq, kind, text };
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    if (kind === "info") {
      this.noticeTimer = setTimeout(() => {
        this.notice = null;
        this.publish();
      }, 6000);
    }
  }
  dismissNotice() {
    this.notice = null;
    this.publish();
  }

  // ---------------------------------------------------------------- configuration
  setSupported(supported: boolean) {
    this.supported = supported;
    this.available = supported;
    this.reason = supported ? null : MSG.unsupported;
    this.sync();
  }

  setMode(mode: VoiceMode) {
    if (this.disposed || mode === this.mode) return;
    if (this.mode === "continuous" && this.pending) this.submitPending();
    this.mode = mode;
    this.interim = "";
    this.clearTimer("silence");
    this.sync();
  }

  /** The microphone switch. Off is a real mute: listening stops and anything not yet sent is thrown away. */
  setMic(on: boolean) {
    if (this.disposed || on === this.micOn) return;
    this.micOn = on;
    if (on) {
      // Turning it back on is the person's way of saying "try again", so a past failure is forgiven.
      if (this.supported) {
        this.available = true;
        this.reason = null;
      }
      this.networkErrors = 0;
      this.unknownErrors = 0;
      this.restarts = [];
      this.notice = null;
    } else {
      const lost = this.pending || this.interim;
      this.resetUtterance();
      this.holding = this.latched = this.flushing = false;
      this.clearTimer("flush");
      this.clearTimer("latch");
      this.stopStt(true);
      if (lost) this.notify("info", "Muted. What you hadn't finished saying was not sent.");
    }
    this.sync();
  }

  /** The microphone was unplugged or taken away while it was on. */
  deviceLost() {
    if (this.disposed) return;
    this.micOn = false;
    this.resetUtterance();
    this.holding = this.latched = this.flushing = false;
    this.stopStt(true);
    this.notify("error", `Your microphone was disconnected. ${MSG.typing} Plug it back in and turn the microphone on to speak again.`);
    this.sync();
  }

  // ---------------------------------------------------------------- the interviewer's side
  /** A reply is about to be spoken (or will not be, if `willSpeak` is false). Remembered so its echo can be recognised. */
  interviewerLine(text: string, willSpeak: boolean) {
    if (this.disposed) return;
    this.lines = [text, ...this.lines].slice(0, 3);
    if (willSpeak) {
      this.speakingExpected = true;
      this.interim = "";
      this.clearTimer("failsafe");
      this.failsafeTimer = setTimeout(() => {
        this.speakingExpected = false;
        this.sync();
      }, SPEAK_FAILSAFE_MS);
    }
    this.sync();
  }

  ttsStarted() {
    if (this.disposed) return;
    this.speakingNow = true;
    this.speakingExpected = false;
    this.clearTimer("failsafe");
    this.interim = "";
    this.sync();
  }

  ttsEnded() {
    if (this.disposed || !this.speakingNow) return;
    this.speakingNow = false;
    if (!this.speakingExpected) {
      this.tailUntil = Date.now() + TAIL_MS;
      this.echoUntil = Date.now() + ECHO_WINDOW_MS;
    }
    this.sync();
  }

  /** Cut the interviewer off. Their words stay in the chat. */
  interrupt(): boolean {
    if (this.disposed || !this.speaking) return false;
    this.deps.cancelSpeech();
    this.speakingNow = false;
    this.speakingExpected = false;
    this.clearTimer("failsafe");
    // The voice stops at once, so there is almost no tail to wait out.
    this.tailUntil = Date.now() + 150;
    this.sync();
    return true;
  }

  /** The person typed an answer. If the interviewer is mid-sentence, they have been answered; stop. */
  typed() {
    this.interrupt();
  }

  // ---------------------------------------------------------------- push-to-talk
  pressTalk() {
    if (this.disposed) return;
    if (!this.supported || !this.available) return;
    if (!this.micOn) {
      this.notify("info", "Turn your microphone on to talk, or type in the chat.");
      return this.publish();
    }
    if (this.mode === "continuous") {
      // In hands-free there is no key to hold. The button means "that's all, send it" or "stop talking".
      if (this.speaking) this.interrupt();
      else if (this.pending) this.submitPending();
      return;
    }
    if (this.latched) return this.finishTalk();
    if (this.flushing) this.flushNow(false);
    if (this.speaking) this.interrupt();
    this.notice = null;
    this.holding = true;
    this.pressAt = Date.now();
    this.sync();
  }

  releaseTalk() {
    if (this.disposed || !this.holding) return;
    this.holding = false;
    if (Date.now() - this.pressAt < TAP_MS) {
      // A tap latches listening on. Tap again to finish. This is how touch and keyboard users talk.
      this.latched = true;
      this.armLatch();
      return this.sync();
    }
    this.finishTalk();
  }

  private armLatch() {
    this.clearTimer("latch");
    this.latchTimer = setTimeout(() => {
      if (!this.latched) return;
      if (!this.pending && !this.interim) this.notify("info", "I stopped listening because I didn't hear anything.");
      this.finishTalk();
    }, LATCH_IDLE_MS);
  }

  private finishTalk() {
    this.holding = false;
    this.latched = false;
    this.clearTimer("latch");
    if (this.running) {
      this.flushing = true;
      this.stt?.stop();
      this.clearTimer("flush");
      this.flushTimer = setTimeout(() => this.flushNow(true), FLUSH_MS);
    } else {
      this.flushNow(false);
    }
    this.publish();
  }

  /** The person said they are done, so send what was heard. This is the one case an unfinished phrase may be used. */
  private flushNow(fromTimeout: boolean) {
    this.clearTimer("flush");
    const wasFlushing = this.flushing;
    this.flushing = false;
    let text = this.pending.trim();
    if (!text && this.interim.trim()) text = this.interim.trim();
    this.resetUtterance();
    if (fromTimeout && this.running) {
      // The recognizer did not wind down in time. Close it, and ignore whatever it says before it ends.
      this.discardUntilEnd = true;
      this.stt?.abort();
    }
    if (isMeaningful(text)) this.deps.submit(text);
    else if (wasFlushing) this.notify("info", "I didn't catch that. Try again, or type your answer.");
    this.sync();
  }

  // ---------------------------------------------------------------- hearing things
  /** The quiet moment after the interviewer stops matters in hands-free mode, where nobody asked the microphone to open. A person who presses push-to-talk has decided to speak, so it opens at once. */
  private tailOver() {
    return this.mode === "push" || Date.now() >= this.tailUntil;
  }

  private accepting() {
    return !this.disposed && this.micOn && this.available && !this.speaking && this.tailOver();
  }

  private events: SttEvents = {
    onStart: () => {
      if (this.disposed) return;
      this.running = true;
      this.discardUntilEnd = false; // a genuinely new session has begun
      this.heardSinceStart = false;
      this.publish();
    },
    onInterim: (text) => this.hearInterim(text),
    onFinal: (text, id) => this.hearFinal(text, id),
    onEnd: () => this.recognizerEnded(),
    onError: (e) => this.recognizerError(e),
  };

  private hearInterim(text: string) {
    if (this.discardUntilEnd || !this.accepting()) return;
    const t = text.trim();
    if (t && Date.now() < this.echoUntil && isEcho(t, this.lines)) return;
    this.interim = t;
    if (t) this.noteActivity();
    this.publish();
  }

  private hearFinal(text: string, id: string) {
    if (this.discardUntilEnd || !this.accepting()) return;
    if (this.seen.has(id)) return;
    this.seen.add(id);
    const t = text.trim();
    if (!t) return;
    if (Date.now() < this.echoUntil && isEcho(t, this.lines)) {
      this.interim = "";
      return this.publish();
    }
    this.pending = mergeFinal(this.pending, t).text;
    this.interim = "";
    this.noteActivity();
    this.publish();
  }

  private noteActivity() {
    this.lastActivity = Date.now();
    this.heardSinceStart = true;
    this.networkErrors = 0;
    this.interimWaits = 0;
    if (this.latched) this.armLatch();
    if (this.mode === "continuous") this.armSilence();
  }

  // ---------------------------------------------------------------- deciding an answer is finished
  private armSilence(extra = 0) {
    this.clearTimer("silence");
    const base = this.deps.silenceMs();
    // "...and" or "...because" is a pause to think, not an ending.
    const wait = extra || Math.min(7000, looksIncomplete(this.pending) ? Math.round(base * 1.6) : base);
    this.silenceTimer = setTimeout(() => this.onSilence(), wait);
  }

  private onSilence() {
    if (this.disposed || this.mode !== "continuous") return;
    if (Date.now() - this.lastActivity < 350) return this.armSilence(400);
    if (!this.pending) {
      // Only unfinished speech so far. It is never sent as an answer. Give the recognizer a little longer
      // to finish the phrase; if it does not, forget it.
      if (this.interim && this.interimWaits++ < 3) return this.armSilence(1000);
      this.interim = "";
      this.interimWaits = 0;
      return this.publish();
    }
    this.submitPending();
  }

  private submitPending() {
    const text = this.pending.trim();
    this.resetUtterance();
    if (isMeaningful(text)) this.deps.submit(text);
    this.sync();
  }

  private resetUtterance() {
    this.pending = "";
    this.interim = "";
    this.interimWaits = 0;
    this.clearTimer("silence");
  }

  // ---------------------------------------------------------------- the recognizer's lifecycle
  private recognizerEnded() {
    if (this.disposed) return;
    this.running = false;
    this.discardUntilEnd = false;
    if (this.flushing) return this.flushNow(false);
    // The browser ends continuous recognition by itself after a while. That is normal; start it again.
    if (this.wantListening()) this.scheduleRestart();
    this.publish();
  }

  private recognizerError(e: SttError) {
    if (this.disposed) return;
    switch (e.code) {
      case "no-speech":
      case "aborted":
        return; // normal. The end event that follows restarts listening if it is wanted.
      case "not-allowed":
        return this.fail(MSG.blocked);
      case "no-device":
        return this.fail(MSG.noDevice);
      case "unsupported":
        return this.fail(MSG.unsupported);
      case "network":
        this.networkErrors += 1;
        if (this.networkErrors >= 2) return this.fail(`${MSG.network} ${MSG.typing}`);
        this.notify("info", "Speech recognition needs an internet connection. Trying again...");
        return this.publish();
      default:
        this.unknownErrors += 1;
        if (this.unknownErrors >= 3) return this.fail(`${MSG.unknown} ${MSG.typing}`);
        this.notify("info", "Voice input hit a problem. Trying again...");
        return this.publish();
    }
  }

  /** Voice can't work. Say why, keep what was already heard, and carry on in text. */
  private fail(reason: string) {
    const text = this.pending.trim();
    this.available = false;
    this.reason = reason.includes(MSG.typing) ? reason : `${reason} ${MSG.typing}`;
    this.holding = this.latched = this.flushing = false;
    this.resetUtterance();
    this.clearTimer("flush");
    this.clearTimer("latch");
    this.stopStt(true);
    this.notify("error", this.reason);
    if (isMeaningful(text)) this.deps.submit(text);
    this.sync();
  }

  private wantListening() {
    return !this.disposed && this.supported && this.available && this.micOn && !this.speaking && this.tailOver() && (this.mode === "continuous" || this.holding || this.latched);
  }

  private scheduleRestart() {
    const now = Date.now();
    this.restarts = this.restarts.filter((t) => now - t < RESTART_WINDOW_MS);
    this.restarts.push(now);
    if (this.restarts.length >= MAX_RESTARTS && !this.heardSinceStart) return this.fail(MSG.unstable);
    this.clearTimer("restart");
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      this.sync();
    }, Math.min(250 * this.restarts.length, 1500));
  }

  private startStt() {
    this.stt ??= this.deps.createStt(this.events);
    this.running = true;
    this.heardSinceStart = false;
    this.stt.start();
  }

  private stopStt(abort: boolean) {
    this.clearTimer("restart");
    if (!this.stt || !this.running) return;
    if (abort) {
      this.stt.abort();
      // Anything the recognizer still says before it reports that it has ended belongs to the answer we just gave up on.
      this.discardUntilEnd = true;
    } else this.stt.stop();
    this.running = false;
  }

  /** Bring the recognizer in line with what should be happening now. Called after every change. */
  private sync() {
    if (this.disposed) return;
    const want = this.wantListening();
    if (want && !this.running && !this.restartTimer && !this.flushing) this.startStt();
    else if (!want && this.running && !this.flushing) this.stopStt(true);
    // Listening is wanted but the quiet period after the interviewer spoke is not over: come back when it is.
    if (!want && this.supported && this.available && this.micOn && !this.speaking && (this.mode === "continuous" || this.holding || this.latched)) {
      const wait = this.mode === "continuous" ? this.tailUntil - Date.now() : 0;
      if (wait > 0) {
        this.clearTimer("tail");
        this.tailTimer = setTimeout(() => this.sync(), wait + 5);
      }
    }
    this.publish();
  }

  // ---------------------------------------------------------------- ending
  /** The interview is over or the page is closing. Nothing may keep listening, speaking or sending. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const k of ["silence", "flush", "latch", "restart", "tail", "failsafe"] as const) this.clearTimer(k);
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.stt?.dispose();
    this.stt = null;
    this.running = false;
    this.listeners.clear();
  }

  private clearTimer(name: "silence" | "flush" | "latch" | "restart" | "tail" | "failsafe") {
    const key = `${name}Timer` as const;
    const t = this[key];
    if (t) clearTimeout(t);
    this[key] = null;
  }
}

export { norm };
