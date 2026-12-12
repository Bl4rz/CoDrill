"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import { PixelLink } from "@/components/pixel/PixelButton";
import { VoiceControls } from "@/components/interview/VoiceControls";
import { clearSession, loadSession } from "@/lib/live/storage";
import { useFullscreen, useMediaQuery } from "@/lib/live/hooks";
import { matchedTerms } from "@/lib/live/job";
import { useLiveInterview, type LiveInterview } from "@/lib/live/useLiveInterview";
import { MODE_INFO, type LiveSession } from "@/lib/live/types";
import { ChatPanel } from "./ChatPanel";
import { ConsolePanel } from "./ConsolePanel";
import { ControlBar } from "./ControlBar";
import { EditorPanel } from "./EditorPanel";
import { BoardIcon, BookIcon, ChatIcon, ClockIcon, CodeIcon } from "./icons";
import { PhaseBar } from "./PhaseBar";
import { ProblemPanel } from "./ProblemPanel";
import { VisualPanel } from "./Visuals";
import { SplitPane } from "./SplitPane";
import { Summary } from "./Summary";
import { Captions, InterviewerTile, SelfTile } from "./Tiles";
import { Whiteboard } from "./Whiteboard";

const clock = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

type WorkTab = "code" | "board";
type MobileTab = "problem" | "code" | "board" | "chat";

/** Reads the saved interview. Sharing is never restored: it has to be switched on again after a reload. */
export function LiveRoomLoader() {
  const [session, setSession] = useState<LiveSession | null | undefined>(undefined);
  useEffect(() => {
    const saved = loadSession();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage once on mount
    setSession(saved ? { ...saved, sharing: false } : null);
  }, []);

  if (session === undefined) {
    return (
      <main className="flex min-h-dvh items-center justify-center" role="status">
        <p className="text-mute">Opening your interview...</p>
      </main>
    );
  }
  if (session === null) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="pixel-heading text-2xl">No interview in progress</h1>
        <p className="text-mute">Set one up in the lobby: pick a mode, a problem level and a length.</p>
        <PixelLink href="/live">Go to the lobby</PixelLink>
      </main>
    );
  }
  return <LiveRoom initial={session} />;
}

function LiveRoom({ initial }: { initial: LiveSession }) {
  const live = useLiveInterview(initial);
  const router = useRouter();
  const fullscreen = useFullscreen();
  const desktop = useMediaQuery("(min-width: 1024px)");
  const [workTab, setWorkTab] = useState<WorkTab>("code");
  const [mobileTab, setMobileTab] = useState<MobileTab>("code");
  const [voiceMenu, setVoiceMenu] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  useEffect(() => {
    document.title = `${live.problem.title} · Codrill Live`;
  }, [live.problem.title]);

  if (live.ended) {
    return (
      <Summary
        session={live.session}
        problem={live.problem}
        feedback={live.feedback}
        onRetryFeedback={live.retryFeedback}
        onNew={() => {
          clearSession();
          router.push("/live");
        }}
      />
    );
  }

  const { session, problem, media } = live;
  const timeLow = live.remainingMs <= 5 * 60_000;
  const timeUp = live.remainingMs <= 0;

  const interviewerTile = (
    <div className="relative">
      <InterviewerTile state={live.interviewerState} expression={live.expression} compact={!desktop} />
      <div className={`absolute right-2 top-2 ${desktop ? "w-[34%] min-w-[96px] max-w-[160px]" : "w-[96px]"}`}>
        <SelfTile stream={media.videoStream} cam={media.cam} mic={media.mic} level={media.level} compact={!desktop} />
      </div>
    </div>
  );

  const chat = (
    <ChatPanel
      messages={session.messages}
      thinking={live.thinking}
      disabled={false}
      assist={{
        mode: session.settings.mode,
        phase: live.phase,
        hintLevel: live.engine.hintLevel,
        onHint: () => live.askForHelp("hint"),
        onStuck: () => live.askForHelp("stuck"),
        onExplain: () => live.askForHelp("explain"),
        onExample: () => live.askForHelp("example"),
        onMoveOn: live.moveOn,
        onSubmitExplanation: live.submitExplanation,
        onNextQuestion: live.askNextQuestion,
        onShowVisual: live.openVisual,
      }}
      issue={live.issue ? { message: live.issue, onRetry: live.retryNow } : null}
      onSend={(text) => live.sendCandidate(text, "chat")}
    />
  );

  const editor = (
    <EditorPanel
      code={session.code}
      onChange={live.setCode}
      readOnly={false}
      shared={session.sharing}
      runner={live.runnerStatus}
      running={live.running}
      onRunScript={live.runScript}
      onRunTests={live.runTests}
    />
  );
  const board = <Whiteboard strokes={session.strokes} onChange={live.setStrokes} readOnly={false} />;
  const consolePanel = (
    <ConsolePanel
      problem={problem}
      result={live.lastResult}
      mode={session.settings.mode}
      runner={live.runnerStatus}
      runnerMessage={live.runnerMessage}
      running={live.running}
      onRestartRunner={live.restartRunner}
    />
  );
  const problemPanel = (
    <ProblemPanel
      problem={problem}
      hintsUsed={live.engine.hintLevel}
      tailoredFor={session.settings.job ? { roleTitle: session.settings.job.roleTitle, matched: matchedTerms(session.settings.job, problem) } : null}
    />
  );

  const tabBtn = (active: boolean) =>
    `inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 px-2 text-sm font-medium uppercase tracking-wider lg:flex-none lg:px-3 ${active ? "border-b-[3px] border-amber text-amber" : "border-b-[3px] border-transparent text-mute hover:text-paper"}`;

  return (
    <div className="flex h-dvh flex-col bg-ink text-paper">
      <TopBar live={live} timeLow={timeLow} />
      <PhaseBar phase={live.phase} compact={!desktop} />
      <Banners live={live} timeUp={timeUp} />

      <main className="min-h-0 flex-1">
        {desktop ? (
          <SplitPane
            direction="row"
            initial={22}
            min={14}
            max={40}
            label="Resize the problem panel"
            className="h-full w-full"
            a={problemPanel}
            b={
              <SplitPane
                direction="row"
                initial={70}
                min={45}
                max={85}
                label="Resize the side panel"
                className="h-full w-full"
                a={
                  <SplitPane
                    direction="column"
                    initial={64}
                    min={25}
                    max={85}
                    label="Resize the console"
                    className="h-full w-full"
                    a={
                      <div className="flex h-full min-h-0 flex-col">
                        <div role="tablist" aria-label="Workspace" className="flex border-b-[3px] border-line bg-ink-3 px-2">
                          <button role="tab" type="button" aria-selected={workTab === "code"} onClick={() => setWorkTab("code")} className={tabBtn(workTab === "code")}>
                            <CodeIcon size={16} /> Code
                          </button>
                          <button role="tab" type="button" aria-selected={workTab === "board"} onClick={() => setWorkTab("board")} className={tabBtn(workTab === "board")}>
                            <BoardIcon size={16} /> Whiteboard
                          </button>
                        </div>
                        <div className={workTab === "code" ? "min-h-0 flex-1" : "hidden"}>{editor}</div>
                        <div className={workTab === "board" ? "min-h-0 flex-1" : "hidden"}>{board}</div>
                      </div>
                    }
                    b={consolePanel}
                  />
                }
                b={
                  <div className="flex h-full min-h-0 flex-col gap-2 bg-ink-2 p-2">
                    {interviewerTile}
                    {live.captionsOn && <Captions line={live.caption} />}
                    <div className="min-h-0 flex-1 border-[3px] border-line">{chat}</div>
                  </div>
                }
              />
            }
          />
        ) : (
          <div className="flex h-full min-h-0 flex-col">
            <div className="shrink-0 bg-ink-2 p-2">{interviewerTile}</div>
            {live.captionsOn && (
              <div className="shrink-0 px-2 pb-2">
                <Captions line={live.caption} />
              </div>
            )}
            <div role="tablist" aria-label="Sections" className="flex shrink-0 justify-around border-b-[3px] border-line bg-ink-3">
              {(
                [
                  ["problem", "Problem", <BookIcon key="p" size={16} />],
                  ["code", "Code", <CodeIcon key="c" size={16} />],
                  ["board", "Board", <BoardIcon key="b" size={16} />],
                  ["chat", "Chat", <ChatIcon key="t" size={16} />],
                ] as const
              ).map(([id, label, icon]) => (
                <button key={id} role="tab" type="button" aria-selected={mobileTab === id} onClick={() => setMobileTab(id)} className={tabBtn(mobileTab === id)}>
                  {icon}
                  <span className="max-[340px]:sr-only">{label}</span>
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1">
              <div className={mobileTab === "problem" ? "h-full" : "hidden"}>{problemPanel}</div>
              <div className={mobileTab === "code" ? "h-full" : "hidden"}>
                <SplitPane direction="column" initial={62} min={25} max={85} label="Resize the console" className="h-full w-full" a={editor} b={consolePanel} />
              </div>
              <div className={mobileTab === "board" ? "h-full" : "hidden"}>{board}</div>
              <div className={mobileTab === "chat" ? "h-full" : "hidden"}>{chat}</div>
            </div>
          </div>
        )}
      </main>

      <div className="relative">
        {voiceMenu && <VoiceMenu live={live} onClose={() => setVoiceMenu(false)} />}
        <ControlBar
          micOn={media.mic.state === "on"}
          camOn={media.cam.state === "on"}
          micWaiting={media.mic.state === "requesting"}
          camWaiting={media.cam.state === "requesting"}
          sharing={session.sharing}
          captions={live.captionsOn}
          voiceOn={live.voice.voiceOn}
          fullscreen={fullscreen}
          ended={false}
          onMic={() => void live.toggleMic()}
          onCam={media.toggleCam}
          onShare={live.toggleSharing}
          onCaptions={() => live.setCaptionsOn(!live.captionsOn)}
          onVoiceMenu={() => setVoiceMenu((v) => !v)}
          voiceMenuOpen={voiceMenu}
          onFullscreen={() => void fullscreen.toggle()}
          onEnd={() => setConfirmEnd(true)}
        />
      </div>

      {live.visualOpen && <VisualPanel id={live.visualOpen} onClose={live.closeVisual} />}

      {confirmEnd && (
        <ConfirmEnd
          onCancel={() => setConfirmEnd(false)}
          onConfirm={() => {
            setConfirmEnd(false);
            live.endInterview();
          }}
        />
      )}
    </div>
  );
}

function TopBar({ live, timeLow }: { live: LiveInterview; timeLow: boolean }) {
  const { session, problem } = live;
  return (
    <header className="flex items-center gap-3 border-b-[3px] border-line bg-ink px-3 py-2">
      <Link href="/hub" className="flex shrink-0 items-center gap-2" aria-label="Codrill hub">
        <Logo />
      </Link>
      <div className="min-w-0">
        <p className="truncate font-display text-sm font-bold leading-tight">{problem.title}</p>
        <p className="truncate text-xs text-mute">
          Codrill Live · {MODE_INFO[session.settings.mode].label}
          {session.settings.job ? ` · ${session.settings.job.roleTitle}` : ""}
        </p>
      </div>
      <div
        className={`ml-auto flex items-center gap-1.5 border-[3px] px-2 py-1 font-mono text-base font-bold tabular-nums ${live.remainingMs <= 60_000 ? "border-red text-red" : timeLow ? "border-amber text-amber" : "border-line"}`}
        role="timer"
        aria-label={`Time remaining ${clock(live.remainingMs)}`}
      >
        <ClockIcon size={16} />
        {clock(live.remainingMs)}
      </div>
    </header>
  );
}

function Banners({ live, timeUp }: { live: LiveInterview; timeUp: boolean }) {
  return (
    <div>
      {live.session.sharing && (
        <p role="status" className="bg-amber px-3 py-1.5 text-center text-sm font-bold text-ink">
          Workspace shared: the interviewer can see your code and run results. It cannot see your screen, camera or whiteboard.
        </p>
      )}
      {!live.online && (
        <p role="alert" className="bg-red px-3 py-1.5 text-center text-sm font-bold text-ink">
          You&apos;re offline. Your work is saved in this browser. The interview continues when you reconnect.
        </p>
      )}
      {live.saveFailed && (
        <p role="alert" className="bg-ink-3 px-3 py-1.5 text-center text-sm text-amber">
          Couldn&apos;t save your progress in this browser, so a reload would lose it.
        </p>
      )}
      {timeUp && (
        <p role="status" className="bg-ink-3 px-3 py-1.5 text-center text-sm text-amber">
          Time is up. Finish your thought, then choose End to see your feedback.
        </p>
      )}
      {(live.media.mic.state === "requesting" || live.media.cam.state === "requesting") && (
        <p role="status" className="bg-ink-3 px-3 py-1.5 text-center text-sm text-amber">
          Your browser is asking for permission to use your {live.media.mic.state === "requesting" ? "microphone" : "camera"}. Choose Allow in the prompt near the address bar.
          Nothing is recorded, and you can continue without it.
        </p>
      )}
      {live.media.mic.state === "failed" && live.media.mic.message && (
        <p role="alert" className="bg-ink-3 px-3 py-1.5 text-center text-sm text-red">
          {live.media.mic.message}
        </p>
      )}
      {live.media.cam.state === "failed" && live.media.cam.message && (
        <p role="alert" className="bg-ink-3 px-3 py-1.5 text-center text-sm text-red">
          {live.media.cam.message}
        </p>
      )}
      {live.media.mic.state === "on" && !live.speech.isSupported && (
        <p role="status" className="bg-ink-3 px-3 py-1.5 text-center text-sm text-mute">
          Your microphone works, but this browser can&apos;t turn speech into text. Use the chat to answer, or try Chrome or Edge.
        </p>
      )}
      {live.speech.error && live.media.mic.state === "on" && (
        <p role="alert" className="bg-ink-3 px-3 py-1.5 text-center text-sm text-red">
          {live.speech.error}
        </p>
      )}
    </div>
  );
}

function VoiceMenu({ live, onClose }: { live: LiveInterview; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest("nav")) onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [onClose]);
  return (
    <div ref={ref} role="dialog" aria-label="Interviewer voice" className="absolute bottom-full left-1/2 z-30 mb-2 w-[min(92vw,32rem)] -translate-x-1/2 border-[3px] border-line bg-ink-2 p-3">
      <p className="mb-2 text-sm text-mute">The interviewer&apos;s voice. Nothing you say is recorded by Codrill.</p>
      <VoiceControls voice={live.voice} />
    </div>
  );
}

function ConfirmEnd({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    keep.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/90 p-4" role="dialog" aria-modal="true" aria-labelledby="end-title">
      <div className="pixel-panel flex w-full max-w-sm flex-col gap-4 p-5">
        <h2 id="end-title" className="pixel-heading text-xl">
          End the interview?
        </h2>
        <p className="text-sm text-mute">You&apos;ll see your results and feedback. You can&apos;t go back into this interview afterwards.</p>
        <div className="flex gap-3">
          <button ref={keep} type="button" onClick={onCancel} className="min-h-11 flex-1 border-[3px] border-line bg-ink-3 px-3 font-medium hover:border-amber">
            Keep going
          </button>
          <button type="button" onClick={onConfirm} className="min-h-11 flex-1 border-[3px] border-red bg-red px-3 font-bold text-ink hover:bg-red-l">
            End interview
          </button>
        </div>
      </div>
    </div>
  );
}
