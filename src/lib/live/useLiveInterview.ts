"use client";

// The brain of the interview room, browser side. It owns the interview engine's state and decides which
// things that happen are worth asking the AI about. Typing, thinking, a plain Run and a failing test run
// are not; a finished answer, a first full pass, a request for help, a phase change and the clock are.
// The pure rules live in lib/live/engine; this file only connects them to the screen and the network.
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, postJson } from "@/lib/api-client";
import { useInterviewerVoice } from "@/lib/useInterviewerVoice";
import { useVoiceLoop } from "@/lib/voice/useVoiceLoop";
import { getProblem } from "./problems";
import { PythonRunner, type RunnerStatus } from "./pyRunner";
import { endsAt, saveSession } from "./storage";
import { useMediaDevices } from "./useMediaDevices";
import { useNow, useOnline } from "./hooks";
import { applyLocalEvent, applyTurnResult, buildTurnRequest, hydrateSession, noteExperience, policyContextFor, type ClientTurnResult } from "./engine/client";
import type { EngineEvent, HelpKind } from "./engine/events";
import { recordRun, type Facts } from "./engine/facts";
import { defaultNext, phaseIndex, type InterviewPhase } from "./engine/phases";
import { idleCheckInDue, shouldCallModel, silenceBeforeSendingMs, timePolicy } from "./engine/policy";
import { enterPhase } from "./engine/state";
import { parsePresent, type PresentAction } from "./present/actions";
import type { LiveFeedback } from "./schemas";
import type { ChatMessage, LiveProblem, LiveSession, RunResult, Speaker, Stroke } from "./types";
import type { CaptionLine, InterviewerState } from "@/components/live/Tiles";
import type { Expression } from "@/components/pixel/Mascot";

// Longer than a network blip needs, because the usual cause is a per-minute token cap on the AI provider, which takes up to a minute to clear.
const RETRY_DELAYS = [6000, 15000, 30000];
const SAVE_DEBOUNCE_MS = 400;
const IDLE_CHECK_EVERY_MS = 20_000;

const uid = () => Math.random().toString(36).slice(2, 10);

interface Pending {
  event: EngineEvent;
  text?: string;
  idleSeconds?: number;
}

export type FeedbackState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: LiveFeedback }
  | { status: "error"; message: string };

export interface LiveInterviewOptions {
  /** Called when the interviewer puts something on the shared panel (already validated). The room decides how to show it. */
  onPresent?: (action: PresentAction, ctx: { typing: boolean }) => void;
}

export function useLiveInterview(initial: LiveSession, options: LiveInterviewOptions = {}) {
  const [session, setSession] = useState<LiveSession>(() => hydrateSession(initial));
  const sessionRef = useRef(session);
  /** Every change to the session goes through here, so the ref and the screen never disagree. */
  const commit = useCallback((fn: (s: LiveSession) => LiveSession) => {
    const next = fn(sessionRef.current);
    sessionRef.current = next;
    setSession(next);
  }, []);

  const problem = getProblem(session.problemId) as LiveProblem;
  const engine = session.engine!;
  const facts = session.facts!;
  const ended = session.status === "ended";

  const media = useMediaDevices();
  const voice = useInterviewerVoice();
  const online = useOnline();
  const now = useNow(1000);

  // ---- Python
  const [runner] = useState(() => new PythonRunner());
  const [runnerStatus, setRunnerStatus] = useState<RunnerStatus>("idle");
  const [runnerMessage, setRunnerMessage] = useState<string | null>(null);
  const [running, setRunning] = useState<"script" | "tests" | null>(null);
  const [lastResult, setLastResult] = useState<RunResult | null>(null);

  // ---- conversation
  const [thinking, setThinking] = useState(false);
  const [issue, setIssue] = useState<string | null>(null);
  // The interviewer's latest line, or what the candidate last said. What is being heard right now (interim
  // speech) is layered on top of this when the caption is read below.
  const [spokenLine, setSpokenLine] = useState<CaptionLine | null>(null);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [saveFailed, setSaveFailed] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>({ status: "idle" });
  const onPresentRef = useRef(options.onPresent);
  useEffect(() => {
    onPresentRef.current = options.onPresent;
  }, [options.onPresent]);
  /** When the candidate last changed their code, so the interviewer never pulls the editor away mid-sentence */
  const lastEditAt = useRef(0);

  const inflight = useRef(false);
  const queue = useRef<Pending[]>([]);
  const failed = useRef<Pending | null>(null);
  const retryCount = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendRef = useRef<(p: Pending) => void>(() => {});
  const lastSeenCode = useRef<string | null>(null);
  const started = useRef(false);
  const captionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const forcedHandled = useRef<Set<string>>(new Set());

  const touch = useCallback(() => commit((s) => ({ ...s, engine: { ...s.engine!, lastActivityAt: Date.now() } })), [commit]);

  const addMessage = useCallback(
    (speaker: Speaker, text: string, via?: ChatMessage["via"]) => {
      commit((s) => ({ ...s, messages: [...s.messages, { id: uid(), speaker, text, at: Date.now(), via }] }));
    },
    [commit],
  );

  // ---------------------------------------------------------------- the voice loop
  const sendCandidateRef = useRef<(text: string, via: "voice" | "chat") => void>(() => {});
  // What the person said aloud becomes a chat message and a request to the interviewer, exactly like typing.
  const answerAloud = useCallback(
    (text: string) => {
      setSpokenLine({ speaker: "you", text });
      sendCandidateRef.current(text, "voice");
    },
    [],
  );
  const loop = useVoiceLoop({
    micOn: media.mic.state === "on",
    micLost: media.mic.failure === "disconnected",
    ended,
    silenceMs: silenceBeforeSendingMs(engine.phase),
    voice,
    onAnswer: answerAloud,
  });
  const loopRef = useRef(loop);
  useEffect(() => {
    loopRef.current = loop;
  });

  // ---------------------------------------------------------------- talking to the interviewer
  const speakReply = useCallback((text: string) => {
    setSpokenLine({ speaker: "interviewer", text });
    if (captionTimer.current) clearTimeout(captionTimer.current);
    // Subtitles stay up for as long as the voice is speaking; they are cleared shortly after it stops (see below),
    // or after a while if there is no voice.
    captionTimer.current = setTimeout(() => setSpokenLine((c) => (c?.speaker === "interviewer" ? null : c)), Math.max(8000, text.length * 90));
    loopRef.current.say(text);
  }, []);
  const speakRef = useRef(speakReply);
  useEffect(() => {
    speakRef.current = speakReply;
  }, [speakReply]);

  // Once the interviewer finishes speaking, leave the subtitle up a few seconds, then clear it.
  const speakingNow = voice.tts.isSpeaking;
  const wasSpeakingRef = useRef(false);
  useEffect(() => {
    if (wasSpeakingRef.current && !speakingNow) {
      if (captionTimer.current) clearTimeout(captionTimer.current);
      captionTimer.current = setTimeout(() => setSpokenLine((c) => (c?.speaker === "interviewer" ? null : c)), 4000);
    }
    wasSpeakingRef.current = speakingNow;
  }, [speakingNow]);

  const runTurn = useCallback(
    async (pending: Pending) => {
      inflight.current = true;
      setThinking(true);
      setIssue(null);
      const t = Date.now();
      const { request, seenCode } = buildTurnRequest({
        session: sessionRef.current,
        event: pending.event,
        message: pending.text,
        code: sessionRef.current.code,
        lastSeenCode: lastSeenCode.current,
        now: t,
        idleSeconds: pending.idleSeconds,
      });
      try {
        const data = await postJson<ClientTurnResult>("/api/live/turn", request);
        lastSeenCode.current = seenCode;
        retryCount.current = 0;
        failed.current = null;
        // The server already validated this. Checking again costs nothing and means nothing unchecked is ever shown.
        const shown = parsePresent(data.present);
        const present = shown.ok ? shown.action : undefined;
        commit((cur) => ({
          ...cur,
          messages: [...cur.messages, { id: uid(), speaker: "interviewer", text: data.message, at: Date.now(), present }],
          engine: { ...applyTurnResult(cur.engine!, data, Date.now()), lastCheckInAt: pending.event.type === "idle_checkin" ? Date.now() : cur.engine!.lastCheckInAt },
        }));
        speakRef.current(data.message);
        // typing: the candidate changed their code a moment ago, so the room should not pull the editor away.
        if (present) onPresentRef.current?.(present, { typing: Date.now() - lastEditAt.current < 4000 });
      } catch (err) {
        failed.current = pending;
        const limited = err instanceof ApiError && (err.reason === "daily_limit" || err.reason === "capacity");
        const turnLimit = err instanceof ApiError && err.reason === "turn_limit";
        const clientError = err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 429;
        if (limited) {
          // The full-screen "come back tomorrow" message explains it. Retrying would only waste time.
          failed.current = null;
        } else if (turnLimit || clientError) {
          failed.current = null;
          setIssue((err as ApiError).message);
        } else if (retryCount.current < RETRY_DELAYS.length) {
          setIssue("Couldn't reach the interviewer. Your work is saved. Retrying...");
          retryTimer.current = setTimeout(() => {
            if (failed.current) sendRef.current(failed.current);
          }, RETRY_DELAYS[retryCount.current++]);
        } else {
          setIssue("Couldn't reach the interviewer.");
        }
      } finally {
        inflight.current = false;
        const next = queue.current.shift();
        if (next) sendRef.current(next);
        else setThinking(false);
      }
    },
    [commit],
  );

  const send = useCallback(
    async (pending: Pending) => {
      if (retryTimer.current) clearTimeout(retryTimer.current);
      if (inflight.current) {
        // One request at a time. If several answers pile up, only the newest one is kept: it carries the
        // others in its recent messages, and the interviewer should answer the latest thing said.
        queue.current = queue.current.filter((p) => p.event.type !== pending.event.type || pending.event.type !== "candidate_response");
        queue.current.push(pending);
        return;
      }
      await runTurn(pending);
    },
    [runTurn],
  );
  useEffect(() => {
    sendRef.current = (p) => void send(p);
  }, [send]);

  /**
   * The one way anything reaches the interviewer. Applies what needs no model (a test run puts you in the
   * testing phase), asks the policy whether this event deserves a request, and only then sends it.
   * `previous` is the facts from before this event, which the policy compares with.
   */
  const dispatch = useCallback(
    (event: EngineEvent, opts: { text?: string; previous?: Facts; idleSeconds?: number } = {}) => {
      const t = Date.now();
      const before = opts.previous ?? sessionRef.current.facts!;
      commit((s) => applyLocalEvent(s, event, t));
      const gate = shouldCallModel(event, policyContextFor(sessionRef.current, t), before);
      if (!gate.call) return false;
      void send({ event, text: opts.text, idleSeconds: opts.idleSeconds });
      return true;
    },
    [commit, send],
  );

  const retryNow = useCallback(() => {
    const f = failed.current;
    retryCount.current = 0;
    if (f) void send(f);
  }, [send]);

  // Back online after a drop: try the failed request again straight away.
  useEffect(() => {
    if (online && failed.current && !inflight.current) {
      retryCount.current = 0;
      void send(failed.current);
    }
  }, [online, send]);

  // The opening turn, once, for a brand new interview. A resumed interview just carries on.
  useEffect(() => {
    if (started.current || ended || session.messages.length > 0) return;
    started.current = true;
    dispatch({ type: "session_start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  // ---------------------------------------------------------------- what the candidate does
  const sendCandidate = useCallback(
    (text: string, via: "voice" | "chat") => {
      const clean = text.trim();
      if (!clean || sessionRef.current.status === "ended") return;
      commit((s) => ({
        ...s,
        messages: [...s.messages, { id: uid(), speaker: "candidate", text: clean, at: Date.now(), via }],
        engine: { ...noteExperience(s.engine!, clean), lastActivityAt: Date.now() },
      }));
      if (via === "chat") loopRef.current.typed();
      dispatch({ type: "candidate_response", via }, { text: clean });
    },
    [commit, dispatch],
  );
  useEffect(() => {
    sendCandidateRef.current = sendCandidate;
  }, [sendCandidate]);

  /** "I've finished explaining": hand the interviewer the whole explanation to examine. */
  const submitExplanation = useCallback(() => {
    const s = sessionRef.current;
    if (s.status === "ended") return;
    const since: string[] = [];
    for (let i = s.messages.length - 1; i >= 0 && s.messages[i].speaker !== "interviewer"; i--) {
      if (s.messages[i].speaker === "candidate") since.unshift(s.messages[i].text);
    }
    const text = since.join(" ").trim() || "I've finished explaining my approach.";
    if (!since.length) addMessage("candidate", text, "chat");
    touch();
    dispatch({ type: "explanation_submitted" }, { text });
  }, [addMessage, dispatch, touch]);

  const askForHelp = useCallback(
    (kind: HelpKind) => {
      const s = sessionRef.current;
      if (s.status === "ended") return;
      const words: Record<HelpKind, string> = {
        hint: s.settings.mode === "learning" ? "Can I have a hint?" : "Could I get a small nudge?",
        stuck: "I'm stuck. Could you point me in the right direction?",
        explain: "Could you explain this to me?",
        example: "Could you show me an example?",
      };
      addMessage("candidate", words[kind], "chat");
      touch();
      dispatch({ type: "help_requested", kind }, { text: words[kind] });
    },
    [addMessage, dispatch, touch],
  );

  /** Ask to move on to the next phase. The rules decide if it is allowed yet. */
  const moveOn = useCallback(() => {
    const e = sessionRef.current.engine!;
    const to = defaultNext(e.phase);
    if (!to || sessionRef.current.status === "ended") return;
    touch();
    dispatch({ type: "phase_transition", to, reason: "candidate" });
  }, [dispatch, touch]);

  const askNextQuestion = useCallback(() => {
    touch();
    dispatch({ type: "followup" });
  }, [dispatch, touch]);

  // ---------------------------------------------------------------- the microphone switch
  const micOn = media.mic.state === "on";
  const toggleMic = useCallback(async () => {
    if (media.mic.state === "on") media.disableMic();
    else await media.enableMic();
  }, [media]);

  const caption: CaptionLine | null = loop.view.interim ? { speaker: "you", text: loop.view.interim, interim: true } : spokenLine;

  // ---------------------------------------------------------------- code and running it
  useEffect(() => {
    const unsub = runner.subscribe((status, message) => {
      setRunnerStatus(status);
      setRunnerMessage(message);
    });
    // Start Python in the background so the first Run is quick.
    void runner.start().catch(() => {});
    return () => {
      unsub();
      runner.dispose();
    };
  }, [runner]);

  // Python comes from a CDN. If it failed while offline, start it again once the connection is back
  // (only on that offline-to-online change, so a CDN that is down cannot cause a retry loop).
  const wasOnline = useRef(true);
  useEffect(() => {
    if (online && !wasOnline.current && runnerStatus === "failed") void runner.restart().catch(() => {});
    wasOnline.current = online;
  }, [online, runnerStatus, runner]);

  // Typing changes the code and the "last active" time locally. It never causes a request.
  const setCode = useCallback(
    (code: string) => {
      lastEditAt.current = Date.now();
      commit((s) => ({ ...s, code, engine: { ...s.engine!, lastActivityAt: Date.now() } }));
    },
    [commit],
  );

  const finishRun = useCallback((result: RunResult) => setLastResult(result), []);

  const runScript = useCallback(async () => {
    if (running || ended) return;
    setRunning("script");
    try {
      const result = await runner.runScript(sessionRef.current.code);
      finishRun(result);
      commit((s) => ({ ...s, facts: recordRun(s.facts!, result, problem, s.code), engine: { ...s.engine!, lastActivityAt: Date.now() } }));
    } catch (err) {
      finishRun({ kind: "script", ok: false, stdout: "", error: err instanceof Error ? err.message : "Couldn't run your code.", timedOut: false, tests: [], ms: 0, at: Date.now() });
    } finally {
      setRunning(null);
    }
  }, [runner, running, ended, finishRun, commit, problem]);

  const runTests = useCallback(async () => {
    if (running || ended) return;
    setRunning("tests");
    try {
      const result = await runner.runTests(sessionRef.current.code, problem.functionName, problem.tests);
      finishRun(result);
      const before = sessionRef.current.facts!;
      const passed = result.tests.filter((t) => t.passed).length;
      commit((s) => ({
        ...s,
        facts: recordRun(s.facts!, result, problem, s.code),
        runs: [...s.runs, { at: result.at, kind: "tests", passed, total: problem.tests.length }],
        engine: { ...s.engine!, lastActivityAt: Date.now() },
      }));
      // The engine decides whether this run is worth the interviewer's attention. Most are not.
      dispatch({ type: "test_run" }, { previous: before });
    } catch (err) {
      finishRun({ kind: "tests", ok: false, stdout: "", error: err instanceof Error ? err.message : "Couldn't run the tests.", timedOut: false, tests: [], ms: 0, at: Date.now() });
    } finally {
      setRunning(null);
    }
  }, [runner, running, ended, problem, finishRun, commit, dispatch]);

  // ---------------------------------------------------------------- sharing, whiteboard, captions
  const toggleSharing = useCallback(() => {
    const on = !sessionRef.current.sharing;
    lastSeenCode.current = null;
    commit((s) => ({ ...s, sharing: on }));
    addMessage(
      "system",
      on
        ? "You are sharing your code editor. The interviewer can see your code and run results. It cannot see your screen, camera or whiteboard."
        : "You stopped sharing your code editor. The interviewer can no longer see your code.",
    );
  }, [commit, addMessage]);

  const setStrokes = useCallback((strokes: Stroke[]) => commit((s) => ({ ...s, strokes })), [commit]);

  // ---------------------------------------------------------------- the clock and quiet spells
  const remainingMs = ended ? 0 : endsAt(session) - now;
  useEffect(() => {
    if (ended) return;
    const s = sessionRef.current;
    const e = s.engine!;
    if (remainingMs <= 5 * 60_000 && remainingMs > 0 && !e.flags.timeWarned) {
      commit((x) => ({ ...x, engine: { ...x.engine!, flags: { ...x.engine!.flags, timeWarned: true } } }));
      addMessage("system", "About 5 minutes remain.");
      dispatch({ type: "time_warning" });
      return;
    }
    if (remainingMs <= 0 && !e.flags.timeUp) {
      commit((x) => ({ ...x, engine: { ...x.engine!, flags: { ...x.engine!.flags, timeUp: true } } }));
      addMessage("system", "Time is up.");
      dispatch({ type: "time_up" });
      return;
    }
    // When the clock says the interview must move to a later phase (not enough time left to keep going), the
    // interviewer should say so rather than leave the candidate working in a phase that no longer applies.
    const forced = timePolicy(policyContextFor(s, Date.now()));
    if (forced && phaseIndex(forced.to) > phaseIndex(e.phase) && !forcedHandled.current.has(forced.to) && !inflight.current) {
      forcedHandled.current.add(forced.to);
      dispatch({ type: "phase_transition", to: forced.to, reason: "time" });
    }
  }, [remainingMs, ended, commit, addMessage, dispatch]);

  // A very long silence gets one gentle check-in. Thinking time is normal and is left alone.
  useEffect(() => {
    if (ended) return;
    const id = setInterval(() => {
      const s = sessionRef.current;
      const e = s.engine!;
      const t = Date.now();
      const due = idleCheckInDue({
        mode: s.settings.mode,
        phase: e.phase,
        idleMs: t - e.lastActivityAt,
        sinceLastCheckInMs: e.lastCheckInAt === null ? null : t - e.lastCheckInAt,
        busy: inflight.current || thinking,
      });
      if (due) dispatch({ type: "idle_checkin" }, { idleSeconds: Math.round((t - e.lastActivityAt) / 1000) });
    }, IDLE_CHECK_EVERY_MS);
    return () => clearInterval(id);
  }, [ended, thinking, dispatch]);

  // ---------------------------------------------------------------- saving
  useEffect(() => {
    const t = setTimeout(() => setSaveFailed(!saveSession(session)), SAVE_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [session]);
  useEffect(() => {
    const flush = () => saveSession(sessionRef.current);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
    };
  }, []);

  // Leaving the room (or closing the tab) must never leave audio, camera or timers running.
  useEffect(
    () => () => {
      if (retryTimer.current) clearTimeout(retryTimer.current);
      if (captionTimer.current) clearTimeout(captionTimer.current);
    },
    [],
  );

  // ---------------------------------------------------------------- ending
  const loadFeedback = useCallback(async (s: LiveSession) => {
    setFeedback({ status: "loading" });
    const p = getProblem(s.problemId) as LiveProblem;
    const e = s.engine!;
    const f = s.facts!;
    try {
      const data = await postJson<LiveFeedback>("/api/live/feedback", {
        settings: s.settings,
        problemId: s.problemId,
        transcript: s.messages.slice(-40).map((m) => ({ speaker: m.speaker, text: m.text.slice(0, 1500) })),
        hintsUsed: Array.from({ length: e.hintLevel }, (_, i) => i),
        elapsedSeconds: Math.max(0, Math.round(((s.endedAt ?? s.startedAt) - s.startedAt) / 1000)),
        finalCode: s.code.slice(0, 8000),
        testsPassed: f.last?.kind === "tests" ? f.last.passed : f.bestPassed,
        testsTotal: p.tests.length,
        runCount: f.testRuns + f.scriptRuns,
        questionsAsked: e.followupsAsked,
        sharedWorkspace: s.sharing || s.messages.some((m) => m.speaker === "system" && m.text.startsWith("You are sharing")),
        phases: [...new Set(e.history.map((h) => h.phase))],
        observations: e.observations.slice(-16).map((o) => ({ criterion: o.criterion, rating: o.rating, evidence: o.evidence, note: o.note })),
      });
      setFeedback({ status: "ready", data });
    } catch (err) {
      setFeedback({ status: "error", message: err instanceof Error ? err.message : "Couldn't write the feedback." });
    }
  }, []);

  const endInterview = useCallback(() => {
    media.stopAll();
    loopRef.current.interrupt();
    voice.tts.cancel();
    if (retryTimer.current) clearTimeout(retryTimer.current);
    queue.current = [];
    commit((s) => {
      const e = enterPhase(s.engine!, "completion", "ended", Date.now());
      return { ...s, status: "ended", endedAt: Date.now(), sharing: false, engine: e };
    });
    saveSession(sessionRef.current);
    void loadFeedback(sessionRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the hook objects are recreated every render
  }, [commit, loadFeedback]);

  // An interview that was already over when the page loaded (a reload on the summary).
  const reloaded = useRef(false);
  useEffect(() => {
    if (!reloaded.current && initial.status === "ended") {
      reloaded.current = true;
      void loadFeedback(sessionRef.current);
    }
  }, [initial, loadFeedback]);

  // ---------------------------------------------------------------- what the tiles show
  const speaking = voice.tts.isSpeaking;
  const interviewerState: InterviewerState = speaking ? "speaking" : thinking ? "thinking" : micOn ? "listening" : "idle";
  const expression: Expression = thinking
    ? "thinking"
    : lastResult?.kind === "tests" && lastResult.ok && now - lastResult.at < 12_000
      ? "impressed"
      : "neutral";

  const phase: InterviewPhase = engine.phase;

  return {
    session,
    problem,
    engine,
    facts,
    phase,
    ended,
    media,
    voiceLoop: loop,
    voice,
    online,
    remainingMs,
    // conversation
    thinking,
    issue,
    retryNow,
    sendCandidate,
    submitExplanation,
    askForHelp,
    moveOn,
    askNextQuestion,
    hintsLeft: Math.max(0, 3 - engine.hintLevel),
    caption,
    captionsOn,
    setCaptionsOn,
    interviewerState,
    expression,
    // mic
    toggleMic,
    // code
    setCode,
    runnerStatus,
    runnerMessage,
    restartRunner: () => void runner.restart().catch(() => {}),
    running,
    lastResult,
    runScript,
    runTests,
    // sharing + whiteboard
    toggleSharing,
    setStrokes,
    // saving + ending
    saveFailed,
    endInterview,
    feedback,
    retryFeedback: () => void loadFeedback(sessionRef.current),
  };
}

export type LiveInterview = ReturnType<typeof useLiveInterview>;
