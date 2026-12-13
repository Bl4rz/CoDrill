"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ChatMessage, InterviewMode } from "@/lib/live/types";
import type { InterviewPhase } from "@/lib/live/engine/phases";
import { describePresent, type PresentAction } from "@/lib/live/present/actions";
import type { ReactNode } from "react";
import { BulbIcon, RefreshIcon, SendIcon } from "./icons";

const MAX_CHARS = 1500;

export interface Assist {
  mode: InterviewMode;
  phase: InterviewPhase;
  hintLevel: number;
  onHint: () => void;
  onStuck: () => void;
  onExplain: () => void;
  onExample: () => void;
  onMoveOn: () => void;
  onSubmitExplanation: () => void;
  onNextQuestion: () => void;
  onShowPresent: (action: PresentAction) => void;
}

const WORKING = ["approach", "implementation", "testing", "complexity", "followups"];

const btn =
  "inline-flex min-h-8 items-center gap-1 border-2 border-line px-1.5 text-xs font-medium hover:border-amber hover:text-amber disabled:cursor-not-allowed disabled:opacity-50";

export function ChatPanel({
  messages,
  thinking,
  disabled,
  assist,
  talk,
  issue,
  onSend,
}: {
  messages: ChatMessage[];
  thinking: boolean;
  disabled: boolean;
  /** Help controls. They differ by mode (a realistic interview has no explain or example) and by phase. */
  assist: Assist;
  /** The mute switch (or push-to-talk bar), shown above the text box. Typing always works without it. */
  talk?: ReactNode;
  /** Set when the last request to the interviewer failed */
  issue: { message: string; onRetry: () => void } | null;
  onSend: (text: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, thinking, issue]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || disabled) return;
    onSend(text.slice(0, MAX_CHARS));
    setDraft("");
  };

  return (
    <section aria-label="Chat" className="flex h-full min-h-0 flex-col bg-ink-2">
      <div className="flex flex-col gap-2 border-b-[3px] border-line bg-ink-3 px-2 py-1.5">
        <h2 className="sr-only">Chat</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Ask the interviewer for help">
          {assist.mode === "learning" ? (
            <>
              <button type="button" onClick={assist.onHint} disabled={disabled || thinking || !WORKING.includes(assist.phase)} className={btn} title={assist.hintLevel >= 3 ? "No hints left" : `Hint ${assist.hintLevel + 1} of 3`}>
                <BulbIcon size={14} /> Hint ({assist.hintLevel}/3)
              </button>
              <button type="button" onClick={assist.onExplain} disabled={disabled || thinking || !WORKING.includes(assist.phase)} className={btn} title="Ask the interviewer to explain an idea">
                Explain
              </button>
              <button type="button" onClick={assist.onExample} disabled={disabled || thinking || !WORKING.includes(assist.phase)} className={btn} title="Ask for an example or a visual demonstration">
                Example
              </button>
            </>
          ) : (
            <button type="button" onClick={assist.onStuck} disabled={disabled || thinking || !WORKING.includes(assist.phase)} className={btn} title="Ask for a small nudge. Realistic interviewers give these sparingly.">
              <BulbIcon size={14} /> I&apos;m stuck
            </button>
          )}
          {["approach", "complexity", "clarification"].includes(assist.phase) && (
            <button type="button" onClick={assist.onSubmitExplanation} disabled={disabled || thinking} className={btn} title="Tell the interviewer you have finished explaining, so they can respond to all of it">
              I&apos;ve finished explaining
            </button>
          )}
          {assist.phase === "followups" && (
            <button type="button" onClick={assist.onNextQuestion} disabled={disabled || thinking} className={btn} title="Ask for the next follow-up question">
              Next question
            </button>
          )}
          {assist.phase !== "completion" && (
            <button type="button" onClick={assist.onMoveOn} disabled={disabled || thinking} className={btn} title="Move on to the next part of the interview, if the interviewer agrees it is time">
              Move on
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2" role="log" aria-live="polite" aria-label="Conversation">
        {messages.length === 0 && !thinking && <p className="py-4 text-sm text-mute">The conversation will appear here. You can talk (turn on your microphone) or type.</p>}
        <ul className="flex flex-col gap-2">
          {messages.map((m) => (
            <li key={m.id} className={m.speaker === "candidate" ? "ml-6 text-right" : m.speaker === "system" ? "text-center" : "mr-6"}>
              {m.speaker === "system" ? (
                <p className="inline-block bg-ink px-2 py-1 text-xs text-mute">{m.text}</p>
              ) : (
                <div className={`inline-block max-w-full px-3 py-2 text-left text-sm leading-snug ${m.speaker === "candidate" ? "bg-line text-paper" : "bg-paper text-ink"}`}>
                  <p className="mb-0.5 text-[11px] font-bold uppercase tracking-widest opacity-70">
                    {m.speaker === "candidate" ? `You${m.via === "voice" ? " (voice)" : ""}` : "Interviewer"}
                  </p>
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  {m.present && m.present.kind !== "close" && (m.present.kind === "workspace" || assist.mode === "learning") && (
                    <button type="button" onClick={() => assist.onShowPresent(m.present as PresentAction)} className="mt-2 inline-flex min-h-9 items-center border-2 border-ink px-2 text-xs font-bold hover:bg-ink hover:text-paper">
                      {m.present.kind === "workspace" ? describePresent(m.present) : `Show: ${describePresent(m.present)}`}
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
          {thinking && (
            <li className="mr-6 text-sm text-mute" aria-label="The interviewer is thinking">
              Interviewer is thinking...
            </li>
          )}
        </ul>
        {issue && (
          <div role="alert" className="mt-2 border-[3px] border-red bg-ink p-2 text-sm">
            <p>{issue.message}</p>
            <button type="button" onClick={issue.onRetry} className="mt-1 inline-flex min-h-9 items-center gap-1.5 border-2 border-line px-2 hover:border-amber hover:text-amber">
              <RefreshIcon size={14} /> Try again
            </button>
          </div>
        )}
        <div ref={end} />
      </div>

      {talk}

      <form onSubmit={submit} className="flex gap-2 border-t-[3px] border-line p-2">
        <label className="sr-only" htmlFor="live-chat-input">
          Message the interviewer
        </label>
        <input
          id="live-chat-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={disabled}
          maxLength={MAX_CHARS}
          placeholder={disabled ? "The interview has ended" : "Type a message..."}
          autoComplete="off"
          className="min-h-11 min-w-0 flex-1 border-[3px] border-line bg-ink px-3 text-base text-paper placeholder:text-mute focus:border-amber focus:outline-none"
        />
        <button
          type="submit"
          disabled={disabled || !draft.trim()}
          className="inline-flex min-h-11 min-w-11 items-center justify-center border-[3px] border-amber bg-amber text-ink hover:bg-amber-l disabled:cursor-not-allowed disabled:opacity-50"
          aria-label="Send message"
        >
          <SendIcon size={18} />
        </button>
      </form>
    </section>
  );
}
