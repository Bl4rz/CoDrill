# Codrill Live: implementation report

Codrill Live is a separate interview mode (`/live`, `/live/room`). It does not touch the game: no XP, coins,
quests or Adventure state, and no database changes (nothing to run in Supabase). Branch: `feature/codrill-live`.

## What was built and verified

| Area | Status |
|---|---|
| Lobby: mode (Learning / Realistic), type, language, difficulty, length (20/30/45), optional job level | Done |
| Device check: mic level meter, camera preview, permission handling | Done |
| Room: resizable panels (mouse, touch, keyboard), tabbed layout on phones, fullscreen | Done |
| Monaco editor (shared Codrill theme), problem + examples, console, per-test results | Done |
| Python execution (Pyodide in a Web Worker), time limit, tracebacks, test harness | Done |
| AI interviewer tile with speaking waveform, live captions, chat, hints, timer | Done |
| Workspace sharing with a persistent banner; the AI sees only what is shared | Done |
| Whiteboard (pen, eraser, colors, widths, undo, clear), saved with the session | Done |
| End interview, summary, AI feedback, transcript download | Done |
| Permission-denied, offline banner, automatic retry, session recovery after reload | Done |
| Hub card and nav links | Done |

Verification: 316 unit/integration tests pass (60 new). A 25-step and a 20-step browser test ran every control
against the real model (see "How it was tested"). The existing game was re-tested against a production build.

## Architectural decisions

- **Code runs in the player's browser, not on your server.** There was no execution system in the repo, and
  running untrusted code server-side needs a real sandbox. Pyodide (CPython compiled to WebAssembly) in a Web
  Worker avoids that risk entirely. A stuck loop is stopped by terminating the worker after 8 s (scripts) or 10 s (tests).
- **Curated, verified problems, not AI-written tests.** Nine problems (3 types x 3 difficulties). Reference
  solutions live in `src/lib/live/solutions.ts` (server/test only, never imported by a component) and are run
  through real Python by the same harness the browser uses. This caught a wrong expected value in my own data.
- **Stateless AI endpoint** (`/api/live/turn`): the browser sends the recent transcript and, only if shared, a
  snapshot of the editor. The prompt builder (`prompt.ts`) is pure and tested: while not shared the interviewer is told
  it cannot see any code; shared, it gets code, run results and a change summary, described as the internal editor
  and never as the candidate's screen. Candidate text is fenced as untrusted data.
- **Privacy:** microphone and camera start off. Audio and video are never recorded, uploaded or sent to the AI. The
  camera is shown back to the person only. Speech becomes text via the browser's own speech recognition (which, in
  some browsers, sends audio to the browser vendor; the lobby says so). Only text reaches the server.
- **Recovery** is `localStorage`, versioned and validated. Sharing is deliberately not restored after a reload.
- **Cost controls:** starting an interview counts as one daily run (`DAILY_SESSION_LIMIT`); every turn also counts
  against the site-wide AI cap; per-IP rate limits were added to `src/proxy.ts`.
- **No new dependencies.** Pyodide and Monaco load from jsDelivr on demand, only inside the room.

## Not done / limitations

- Only **Python** is executable. JavaScript and Java are listed but disabled in the lobby.
- **No server-side persistence or history.** Recovery works in the same browser only; there is no cross-device
  resume and no saved interview history.
- The problem is fixed per type and difficulty (no variety, no AI-generated problems).
- The **whiteboard is invisible to the interviewer** (no image is sent) and is single-user. It says so.
- The waveform is a speaking indicator, not a measurement of the audio.
- No barge-in: listening pauses while the interviewer speaks.
- No microphone/camera device picker; panel sizes are not remembered between visits.
- Memory limits are not enforced (a program that allocates enormous memory can crash its tab). Code runs in a
  same-origin worker, which is fine for your own code but not for running other people's code.
- Pyodide (about 10 MB) and Monaco need the network the first time; opening the room offline cannot load them.
- In Realistic mode a hint request counts as used even if the interviewer chooses not to give one.
- The interview does not end by itself at zero: the interviewer wraps up and the player ends it.

## How it was tested

- `tests/live/*`: problem bank under real Python, harness edge cases (syntax errors, recursion, mutation, bool vs int),
  prompt rules (sharing, injection, modes, hints), schemas, session storage, media error mapping.
- Browser: lobby to summary with the real model; Python pass/fail/print/error/infinite loop and recovery; sharing off
  vs on; mic and camera on/off; permission denied; whiteboard draw/undo; keyboard resize; captions; reload recovery;
  offline then reconnect; realistic-mode hidden tests; fullscreen; 390 and 768 px layouts (no sideways scroll,
  44 px targets).
- **Not tested on real hardware:** my test browser could not open real microphone or camera devices, so I stubbed
  `getUserMedia` with synthetic streams and the speech recogniser with a fake. The device code paths ran, but real
  speech recognition, a real webcam, iOS Safari and screen readers still need a human pass.


## The interview engine (Live 6)

The interviewer is a state machine plus a model. The rules decide *what is allowed*; the model decides *what to say*.

**Phases (11):** introduction, experience, problem, clarify, approach, code, test, complexity, follow-ups, your questions, wrap-up. `engine/phases.ts` holds the legal transitions. `engine/policy.ts` holds the guards (realistic mode needs an approach discussion before coding; tests need code or a run; follow-ups need complexity first), per-phase exchange budgets (so it cannot linger in small talk) and clock pacing (one step at a time toward coding, a hard move to your-questions with ~12% of the time left). The model may *propose* a phase; `reconcilePhase` accepts or overrides it.

**Events, not keystrokes.** Only these can reach the AI: a finished answer (voice or chat), a submitted explanation, a test run that the policy says is worth it, an explicit help request, a phase transition, a follow-up request, a time warning / time up, and one idle check-in after a long silence. Typing, a plain Run, and most failing test runs are handled locally (realistic mode calls the model on every 3rd consecutive failure; learning mode on a first run, a change of result and every 2nd failure; a first full pass always).

**Context per turn (compact):** phase, time left and pace, exchange count, a rolling summary (<= 900 chars, written by the model each turn), the last 8 messages, difficulty, hint level, the problem and a server-only rubric, and, only when the workspace is shared, the code, a diff summary and the verified test facts.

**Honesty.** `engine/facts.ts` records what actually ran. The prompt gets a FACTS block ("NOT AVAILABLE" when the editor is not shared). Replies are checked for claims ("all tests pass", wrong counts, "your code runs") that the facts do not support; on a violation there is one repair attempt, then the offending sentences are removed. In realistic mode a leak guard checks for rubric spoilers the same way. These are heuristic safety nets, not proofs. Observations about code are downgraded to "inferred" when the workspace is not shared.

**Structured output.** One forced tool call, `submit_interviewer_turn`, validated with zod: message (<= 900), phase, next action, optional visual id (closed list, learning mode only), up to 5 observations (criterion, rating, observed/inferred, note) and the new summary. One repair for a bad shape, then a plain-text degrade.

**Untrusted data.** Candidate speech, code, console output and job text are fenced in tags and neutralized; the system prompt says to treat them as data.

**Modes.** Realistic: no immediate answers, asks for reasoning, data-structure choice, edge cases and complexity; a hint request before an attempt is declined; level 3 only when the candidate says they are stuck; waits longer before replying. Learning: hints 1-3, "Explain" and "Example" buttons, and six interactive demonstrations (hash lookup, sliding window, merge, queue window, Big-O, off-by-one) opened from the interviewer's message.

**Provider-independent.** `src/lib/ai/` has one `AiProvider` interface and adapters for Groq (default), any OpenAI-compatible endpoint, and Anthropic. Keys stay on the server.

| Env var | Meaning | Default |
|---|---|---|
| `LIVE_AI_PROVIDER` | `groq`, `openai-compatible` or `anthropic` | `groq` |
| `LIVE_AI_MODEL` | model name | provider default (Groq: `GROQ_MODEL`) |
| `LIVE_AI_BASE_URL` / `LIVE_AI_API_KEY` | for OpenAI-compatible | none |
| `LIVE_AI_STRUCTURED` | `tools` or `json` mode | `tools` |
| `ANTHROPIC_API_KEY` | for the Anthropic adapter | none |
| `LIVE_AI_TIMEOUT_MS` | per-request timeout | 30000 |
| `LIVE_AI_MAX_TOKENS` | output cap per turn | 900 |
| `LIVE_AI_TEMPERATURE` | sampling temperature | provider default |
| `LIVE_MAX_TURNS` | per-interview turn cap (client-reported, so a soft limit) | 80 |

**Limits to know about.**
- A turn costs about 2,100 input tokens plus up to 900 output tokens. The Groq key in use has an 8,000 tokens-per-minute cap, so about 2-3 turns fit in a minute for the whole site. Use a higher tier or another provider (via the adapters) before real traffic.
- Only Groq was tested against a real service. The OpenAI-compatible adapter was tested against a local mock server and the Anthropic adapter against a fake client.
- The claim and spoiler guards are heuristics.
- Real mic, camera, speech recognition and iOS Safari have not been tested.


## Voice (Live 7)

Low-cost by design: nothing here needs a paid voice service.

**Speech to text** goes through one interface, `SttProvider` (`src/lib/voice/types.ts`): `start`, `stop` (let the last phrase finish), `abort`, `dispose`, and events for interim text, final text, start, end and error. The browser's recognizer (`browserStt.ts`) is the only provider today. To add a streaming service or a real-time voice service, write a function with the `SttFactory` signature, return it from `pickProvider` in `stt.ts`, and update `VoicePrivacy.tsx` first, because audio would then go to that service.

**Turn-taking** is `turnController.ts`, a plain class with no React or browser calls, tested with a fake recognizer and a fake clock (`tests/live/voice-turn.test.ts`). Its rules:
- *Push-to-talk (default).* Hold the button to talk and release to send. A quick tap latches listening on and a second tap sends, for touch and keyboard users. Enter on the focused button is a tap. A latched turn that hears nothing ends itself after 15 s.
- *Hands-free (optional).* Only offered on desktop Chrome and Edge (`support.ts`), where continuous recognition is dependable. The interviewer waits for a pause before treating an answer as finished. The pause comes from the interview phase (longer in approach and complexity) and is stretched when the last word is "and", "because", "so"...
- *Finished phrases only.* An unfinished (interim) phrase is shown as a subtitle but never sent as an answer. The one exception is push-to-talk when the person releases: they have said they are done.
- *Duplicates.* A result delivered twice, replayed under a new id, or replayed with a few extra words is one phrase.
- *Never hearing itself.* The microphone is closed while the interviewer speaks and, in hands-free mode, for 0.7 s after. For 3.5 s after it stops, a phrase that repeats the interviewer's words (80 percent overlap, four words or more) is dropped. A short answer such as "yes" is never judged. Push-to-talk opens the microphone straight away: a press is a deliberate decision to speak.
- *Interrupt.* A "Stop talking" button on the interviewer tile, pressing talk while it speaks, or typing, all cut the voice at once. Its words stay in the chat.
- *The interviewer does not talk over you.* If you are mid-answer when its reply arrives, the reply goes to the chat and is not spoken. Voice settings has Repeat.
- *Mute.* Turning the microphone off stops recognition, releases the device, and discards anything not yet sent (and says so).
- *Failures never trap you.* Blocked permission, no device, an unplugged device (the track ends), two network errors, a recognizer that keeps stopping, an unsupported browser: each says why and how to fix it, and the interview continues by typing. Turning the microphone off and on again is the retry.
- *Ending.* Ending the interview aborts recognition, cancels speech, stops every track and ignores anything that arrives afterwards.

**Interviewer voice.** Order of preference is unchanged: the on-device **Better voice** (Kokoro, open source, WebGPU, about 330 MB, opt-in) when enabled, then the server voice, then the browser's voice. New: a speed setting (0.7x to 1.5x, saved on the device) applied to all three; pauses between sentences in Better voice (longer after a question); and `prepareForSpeech` rewrites text for the ear ("O(n log n)" becomes "O of n log n", `two_sum` becomes "two sum", "7/7" becomes "seven of seven") while the chat and subtitles keep the original. Better voice is offered in the lobby and in voice settings. If the server voice fails while a line is being spoken, the line is said again with the browser voice instead of being lost.

**Subtitles** show what the interviewer is saying (up to 4 s after it stops) and what you are saying, live. They are line level, not word-synchronised.

**Privacy.** `VoicePrivacy.tsx` (lobby and voice settings) says what stays on the device and what is sent where. In short: camera video is shown only to you; Codrill never receives microphone audio; the browser's own recognizer sends audio to its vendor (Google, Microsoft or Apple); the text of what you say or type goes to Codrill's server and its AI provider, and the server does not save it; the server voice receives only the interviewer's words. A test fails the build if the voice or media code gains `MediaRecorder`, file or canvas capture, or an upload.

**Fairness.** `src/lib/live/fairness.ts` is one rule used by both the interviewer and the feedback prompt: never infer or score accent, voice, speaking speed, looks, emotion, eye contact, age, gender, ethnicity or personality; treat odd transcription as a recognizer error; give typists exactly the same interview.

**Tested.** 39 controller unit tests, 27 provider/utility tests, and a 67-check browser suite (stubbed recognizer, microphone and synthesizer): push-to-talk, hands-free, duplicates, echo, interrupt, mute, text-only completion, permission denied, unsupported browser, unplugged device, recognizer errors, speed, camera, privacy, and teardown.

**Not tested here.** A real microphone and the real Web Speech service (so accuracy, accents, and iOS Safari are unverified), and the Kokoro changes (speed, sentence pauses), because the test browser has no WebGPU. Hands-free is gated by user agent, which is a heuristic.
