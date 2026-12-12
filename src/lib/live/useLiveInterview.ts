"use client";

// The brain of the interview room. It owns the conversation with the AI interviewer, the
// candidate's voice input, running code, the workspace-sharing rules, the clock and saving, and
// hands the layout a plain set of state and actions. Layout lives in components/live/LiveRoom.tsx.
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, postJson } from "@/lib/api-client";
import { useInterviewerVoice } from "@/lib/useInterviewerVoice";
import { useSpeechRecognition } from "@/lib/useSpeechRecognition";
import { getProblem } from "./problems";
import { PythonRunner, type RunnerStatus } from "./pyRunner";
import { summarizeChanges } from "./prompt";
import { endsAt, saveSession } from "./storage";
import { useMediaDevices } from "./useMediaDevices";
import { useNow, useOnline } from "./hooks";
import type { TurnEvent } from "./schemas";
import type { LiveFeedback } from "./schemas";
import type { ChatMessage, LiveProblem, LiveSession, RunResult, Speaker, Stroke, WorkspaceSnapshot } from "./types";
import type { CaptionLine, InterviewerState } from "@/components/live/Tiles";
import type { Expression } from "@/components/pixel/Mascot";

const TRANSCRIPT_LIMIT = 24;
/** After this much quiet, what the browser heard is sent to the interviewer as one message. */
const SILENCE_MS = 1800;
const RETRY_DELAYS = [4000, 8000, 16000];
const RUN_REACTION_GAP_MS = 30_000;
const SAVE_DEBOUNCE_MS = 400;

const uid = () => Math.random().toString(36).slice(2, 10);

interface Pending {
  event: TurnEvent;
  message?: string;
}

export type FeedbackState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: LiveFeedback }
  | { status: "error"; message: string };

function failureList(problem: LiveProblem, result: RunResult) {
  return result.tests
    .filter((t) => !t.passed)
    .slice(0, 5)
    .map((t) => {
      const test = problem.tests[t.index];
      return {
        index: t.index,
        args: JSON.stringify(test?.args ?? []).slice(0, 400),
        expected: JSON.stringify(test?.expected ?? null).slice(0, 400),
        actual: t.actual ? t.actual.slice(0, 400) : null,
        error: t.error ? t.error.slice(0, 600) : null,
      };
    });
}

export function useLiveInterview(initial: LiveSession) {
  const [session, setSession] = useState<LiveSession>(initial);
  const problem = getProblem(session.problemId) as LiveProblem;
  const ended = session.status === "ended";

  const media = useMediaDevices();
  const speech = useSpeechRecognition();
  const voice = useInterviewerVoice();
  const online = useOnline();
  const now = useNow(1000);

  // ---- Python
  const [runner] = useState(() => new PythonRunner());
  const [runnerStatus, setRunnerStatus] = useState<RunnerStatus>("idle");
  const [runnerMessage, setRunnerMessage] = useState<string | null>(null);
  const [running, setRunning] = useState<"script" | "tests" | null>(null);
  const [lastResult, setLastResult] = useState<RunResult | null>(null);
  const lastResultRef = useRef<RunResult | null>(null);

  // ---- conversation
  const [thinking, setThinking] = useState(false);
  const [issue, setIssue] = useState<string | null>(null);
  // The interviewer's latest line, or what the candidate last said. What is being heard right now
  // (interim speech) is layered on top of this when the caption is read, below.
  const [spokenLine, setSpokenLine] = useState<CaptionLine | null>(null);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [saveFailed, setSaveFailed] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>({ status: "idle" });

  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const inflight = useRef(false);
  const queue = useRef<Pending[]>([]);
  const failed = useRef<Pending | null>(null);
  const retryCount = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSeenCode = useRef<string | null>(null);
  const lastReactionAt = useRef(0);
  const started = useRef(false);
  const captionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const update = useCallback((fn: (s: LiveSession) => LiveSession) => setSession((s) => fn(s)), []);

  const addMessage = useCallback(
    (speaker: Speaker, text: string, via?: ChatMessage["via"]) => {
      update((s) => ({ ...s, messages: [...s.messages, { id: uid(), speaker, text, at: Date.now(), via }] }));
    },
    [update],
  );

  // ---------------------------------------------------------------- the interviewer
  const workspaceSnapshot = useCallback((): WorkspaceSnapshot | null => {
    const s = sessionRef.current;
    if (!s.sharing) return null; // nothing leaves the editor unless the candidate shared it
    const result = lastResultRef.current;
    const p = getProblem(s.problemId) as LiveProblem;
    const snapshot: WorkspaceSnapshot = {
      language: s.settings.language,
      code: s.code.slice(0, 8000),
      changes: summarizeChanges(lastSeenCode.current, s.code),
      lastRun: result
        ? {
            kind: result.kind,
            passed: result.tests.filter((t) => t.passed).length,
            total: result.kind === "tests" ? p.tests.length : 0,
            error: result.error ? result.error.slice(0, 2000) : null,
            stdout: result.stdout.slice(0, 2000),
            timedOut: result.timedOut,
            failures: failureList(p, result),
          }
        : null,
    };
    lastSeenCode.current = s.code;
    return snapshot;
  }, []);

  const speakReply = useCallback(
    (text: string) => {
      setSpokenLine({ speaker: "interviewer", text });
      if (captionTimer.current) clearTimeout(captionTimer.current);
      captionTimer.current = setTimeout(() => setSpokenLine((c) => (c?.speaker === "interviewer" ? null : c)), Math.max(5000, text.length * 70));
      voice.say(text);
    },
    [voice],
  );
  const speakRef = useRef(speakReply);
  useEffect(() => {
    speakRef.current = speakReply;
  }, [speakReply]);

  const sendRef = useRef<(p: Pending) => void>(() => {});
  const questionPending = useRef(false);

  const runTurn = useCallback(
    async (pending: Pending) => {
      inflight.current = true;
      setThinking(true);
      setIssue(null);
      const s = sessionRef.current;
      // The latest candidate message travels as `message`, so leave it out of the history.
      let willRetry = false;
      let history = s.messages;
      if (pending.event === "message" && history.length && history[history.length - 1].speaker === "candidate") history = history.slice(0, -1);
      try {
        const data = await postJson<{ reply: string; hintIndex: number | null }>("/api/live/turn", {
          settings: s.settings,
          problemId: s.problemId,
          event: pending.event,
          message: pending.message,
          transcript: history.slice(-TRANSCRIPT_LIMIT).map((m) => ({ speaker: m.speaker, text: m.text.slice(0, 1500) })),
          hintsUsed: s.hintsUsed,
          questionIndex: s.questionsAsked ?? 0,
          elapsedSeconds: Math.max(0, Math.round((Date.now() - s.startedAt) / 1000)),
          workspace: workspaceSnapshot(),
        });
        retryCount.current = 0;
        failed.current = null;
        update((cur) => ({
          ...cur,
          messages: [...cur.messages, { id: uid(), speaker: "interviewer", text: data.reply, at: Date.now() }],
          hintsUsed: data.hintIndex !== null && data.hintIndex !== undefined && !cur.hintsUsed.includes(data.hintIndex) ? [...cur.hintsUsed, data.hintIndex] : cur.hintsUsed,
          questionsAsked: pending.event === "question" ? (cur.questionsAsked ?? 0) + 1 : cur.questionsAsked,
        }));
        speakRef.current(data.reply);
      } catch (err) {
        failed.current = pending;
        const limited = err instanceof ApiError && (err.reason === "daily_limit" || err.reason === "capacity");
        const clientError = err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 429;
        if (limited) {
          // The full-screen "come back tomorrow" message explains it. Retrying would only waste time.
          failed.current = null;
        } else if (clientError) {
          setIssue(err.message);
        } else if (retryCount.current < RETRY_DELAYS.length) {
          setIssue("Couldn't reach the interviewer. Your work is saved. Retrying...");
          willRetry = true;
          retryTimer.current = setTimeout(() => {
            if (failed.current) sendRef.current(failed.current);
          }, RETRY_DELAYS[retryCount.current++]);
        } else {
          setIssue("Couldn't reach the interviewer.");
        }
      } finally {
        // A question that is waiting to be retried stays "pending", so a second one is not asked on top of it.
        if (pending.event === "question" && !willRetry) questionPending.current = false;
        inflight.current = false;
        const next = queue.current.shift();
        if (next) sendRef.current(next);
        else setThinking(false);
      }
    },
    [update, workspaceSnapshot],
  );

  const send = useCallback(
    async (pending: Pending) => {
      if (retryTimer.current) clearTimeout(retryTimer.current);
      if (inflight.current) {
        // One request at a time. Several candidate messages in a row collapse into the latest.
        queue.current = queue.current.filter((p) => p.event !== pending.event || pending.event !== "message");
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
    void send({ event: "start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  const sendCandidate = useCallback(
    (text: string, via: ChatMessage["via"]) => {
      const clean = text.trim();
      if (!clean || sessionRef.current.status === "ended") return;
      addMessage("candidate", clean, via);
      void send({ event: "message", message: clean });
    },
    [addMessage, send],
  );

  // ---- role-specific questions (only when the candidate added a job posting)
  const job = session.settings.job ?? null;
  const questionsTotal = job?.questions.length ?? 0;
  const questionsAsked = session.questionsAsked ?? 0;
  const questionsLeft = Math.max(0, questionsTotal - questionsAsked);

  const askJobQuestion = useCallback(
    (auto: boolean) => {
      const s = sessionRef.current;
      const total = s.settings.job?.questions.length ?? 0;
      if (s.status === "ended" || questionPending.current || total === 0) return;
      const asked = s.questionsAsked ?? 0;
      if (asked >= total || (auto && asked > 0)) return;
      questionPending.current = true;
      void send({ event: "question" });
    },
    [send],
  );
  const askJobQuestionRef = useRef(askJobQuestion);
  useEffect(() => {
    askJobQuestionRef.current = askJobQuestion;
  }, [askJobQuestion]);

  const askForHint = useCallback(() => {
    if (sessionRef.current.status === "ended") return;
    addMessage("candidate", sessionRef.current.settings.mode === "learning" ? "Can I have a hint?" : "I'm stuck. Could you nudge me?", "chat");
    void send({ event: "hint" });
  }, [addMessage, send]);

  // ---------------------------------------------------------------- voice input
  const micOn = media.mic.state === "on";
  const speaking = voice.tts.isSpeaking;
  const sendCandidateRef = useRef(sendCandidate);
  useEffect(() => {
    sendCandidateRef.current = sendCandidate;
  }, [sendCandidate]);

  // While the interviewer is talking, stop listening, so it doesn't hear itself. Resume after.
  useEffect(() => {
    if (!micOn || !speech.isSupported || ended) {
      speech.stop();
      return;
    }
    if (speaking) {
      speech.stop();
      return;
    }
    const t = setTimeout(() => speech.start(), 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start/stop are stable
  }, [micOn, speaking, speech.isSupported, ended]);

  // What the browser heard becomes a caption right away, and a message once there is a pause.
  const heard = speech.transcript;
  useEffect(() => {
    if (!micOn || !heard.trim()) return;
    const t = setTimeout(() => {
      const text = heard.trim();
      if (text.length < 3) return;
      speech.stop();
      setSpokenLine({ speaker: "you", text });
      sendCandidateRef.current(text, "voice");
      setTimeout(() => speech.start(), 500);
    }, SILENCE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- depends on the transcript only
  }, [heard, micOn]);

  const caption: CaptionLine | null = micOn && heard.trim() ? { speaker: "you", text: heard, interim: true } : spokenLine;

  const toggleMic = useCallback(async () => {
    if (media.mic.state === "on") {
      media.disableMic();
      speech.stop();
    } else {
      await media.enableMic();
    }
  }, [media, speech]);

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

  const setCode = useCallback((code: string) => update((s) => ({ ...s, code })), [update]);

  const finishRun = useCallback((result: RunResult) => {
    lastResultRef.current = result;
    setLastResult(result);
  }, []);

  // The first time every test passes, the interviewer moves on to the role-specific questions.
  useEffect(() => {
    if (!lastResult || lastResult.kind !== "tests" || !lastResult.ok) return;
    const t = setTimeout(() => askJobQuestionRef.current(true), 2500);
    return () => clearTimeout(t);
  }, [lastResult]);

  const runScript = useCallback(async () => {
    if (running || ended) return;
    setRunning("script");
    try {
      finishRun(await runner.runScript(sessionRef.current.code));
    } catch (err) {
      finishRun({ kind: "script", ok: false, stdout: "", error: err instanceof Error ? err.message : "Couldn't run your code.", timedOut: false, tests: [], ms: 0, at: Date.now() });
    } finally {
      setRunning(null);
    }
  }, [runner, running, ended, finishRun]);

  const runTests = useCallback(async () => {
    if (running || ended) return;
    setRunning("tests");
    try {
      const result = await runner.runTests(sessionRef.current.code, problem.functionName, problem.tests);
      finishRun(result);
      const passed = result.tests.filter((t) => t.passed).length;
      update((s) => ({ ...s, runs: [...s.runs, { at: result.at, kind: "tests", passed, total: problem.tests.length }] }));
      // If the interviewer can see the workspace, it reacts to the result (not more than every 30 s).
      if (sessionRef.current.sharing && Date.now() - lastReactionAt.current > RUN_REACTION_GAP_MS) {
        lastReactionAt.current = Date.now();
        void send({ event: "run" });
      }
    } catch (err) {
      finishRun({ kind: "tests", ok: false, stdout: "", error: err instanceof Error ? err.message : "Couldn't run the tests.", timedOut: false, tests: [], ms: 0, at: Date.now() });
    } finally {
      setRunning(null);
    }
  }, [runner, running, ended, problem, finishRun, update, send]);

  // ---------------------------------------------------------------- sharing, whiteboard, captions
  const toggleSharing = useCallback(() => {
    const on = !sessionRef.current.sharing;
    lastSeenCode.current = null;
    update((s) => ({ ...s, sharing: on }));
    addMessage(
      "system",
      on
        ? "You are sharing your code editor. The interviewer can see your code and run results. It cannot see your screen, camera or whiteboard."
        : "You stopped sharing your code editor. The interviewer can no longer see your code.",
    );
  }, [update, addMessage]);

  const setStrokes = useCallback((strokes: Stroke[]) => update((s) => ({ ...s, strokes })), [update]);

  // ---------------------------------------------------------------- the clock
  const endMs = endsAt(session);
  const remainingMs = ended ? 0 : endMs - now;
  useEffect(() => {
    if (ended) return;
    // Past about half the time with no role question asked yet: ask one, so the discussion part is not skipped.
    if (remainingMs <= sessionRef.current.settings.durationMinutes * 60_000 * 0.45) askJobQuestionRef.current(true);
    const has = (text: string) => sessionRef.current.messages.some((m) => m.speaker === "system" && m.text === text);
    if (remainingMs <= 5 * 60_000 && remainingMs > 0 && !has("About 5 minutes remain.")) {
      addMessage("system", "About 5 minutes remain.");
      void send({ event: "timewarn" });
    }
    if (remainingMs <= 0 && !has("Time is up.")) {
      addMessage("system", "Time is up.");
      void send({ event: "wrapup" });
    }
  }, [remainingMs, ended, addMessage, send]);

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
    const last = [...s.runs].reverse().find((r) => r.kind === "tests");
    try {
      const data = await postJson<LiveFeedback>("/api/live/feedback", {
        settings: s.settings,
        problemId: s.problemId,
        transcript: s.messages.slice(-60).map((m) => ({ speaker: m.speaker, text: m.text.slice(0, 1500) })),
        hintsUsed: s.hintsUsed,
        elapsedSeconds: Math.max(0, Math.round(((s.endedAt ?? Date.now()) - s.startedAt) / 1000)),
        finalCode: s.code.slice(0, 8000),
        testsPassed: last?.passed ?? 0,
        testsTotal: p.tests.length,
        runCount: s.runs.length,
        questionsAsked: s.questionsAsked ?? 0,
        sharedWorkspace: s.sharing || s.messages.some((m) => m.speaker === "system" && m.text.startsWith("You are sharing")),
      });
      setFeedback({ status: "ready", data });
    } catch (err) {
      setFeedback({ status: "error", message: err instanceof Error ? err.message : "Couldn't write the feedback." });
    }
  }, []);

  const endInterview = useCallback(() => {
    media.stopAll();
    speech.stop();
    voice.tts.cancel();
    if (retryTimer.current) clearTimeout(retryTimer.current);
    queue.current = [];
    const done: LiveSession = { ...sessionRef.current, status: "ended", endedAt: Date.now(), sharing: false };
    setSession(done);
    saveSession(done);
    void loadFeedback(done);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the hook objects are recreated every render
  }, [loadFeedback]);

  // An interview that was already over when the page loaded (a reload on the summary).
  const reloaded = useRef(false);
  useEffect(() => {
    if (!reloaded.current && initial.status === "ended") {
      reloaded.current = true;
      void loadFeedback(initial);
    }
  }, [initial, loadFeedback]);

  // ---------------------------------------------------------------- what the tiles show
  const interviewerState: InterviewerState = speaking ? "speaking" : thinking ? "thinking" : micOn ? "listening" : "idle";
  const expression: Expression = thinking
    ? "thinking"
    : lastResult?.kind === "tests" && lastResult.ok && now - lastResult.at < 12_000
      ? "impressed"
      : "neutral";

  const hintsLeft = Math.max(0, problem.hints.length - session.hintsUsed.length);

  return {
    session,
    problem,
    ended,
    media,
    speech,
    voice,
    online,
    remainingMs,
    // conversation
    thinking,
    issue,
    retryNow,
    sendCandidate,
    askForHint,
    hintsLeft,
    job,
    questionsLeft,
    askNextQuestion: () => askJobQuestion(false),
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
