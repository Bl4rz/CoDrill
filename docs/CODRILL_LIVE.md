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
- A turn costs about 2,000 to 2,900 input tokens (the larger figure when the whole library is offered) plus up to 900 output tokens (Groq counts the full 1,536-token output allowance against the limit up front, so a request "costs" about 3,200). The Groq key in use (`openai/gpt-oss-20b`, free `on_demand` tier) has **two** caps, both for the whole site: 8,000 tokens per minute (about 2-3 turns a minute) and **200,000 tokens per day**, which is roughly 60 turns, a few interviews. The daily one is the real ceiling, and it was found by hitting it (`429 ... on tokens per day (TPD): Limit 200000`), because a tiny request still succeeds and the response headers only show the per-minute figure. Use a paid tier or another provider (via the adapters) before real traffic.
- Only Groq was tested against a real service. The OpenAI-compatible adapter was tested against a local mock server and the Anthropic adapter against a fake client.
- The claim and spoiler guards are heuristics.
- Real mic, camera, speech recognition and iOS Safari have not been tested.


## Voice (Live 7)

Low-cost by design: nothing here needs a paid voice service.

**Speech to text** goes through one interface, `SttProvider` (`src/lib/voice/types.ts`): `start`, `stop` (let the last phrase finish), `abort`, `dispose`, and events for interim text, final text, start, end and error. The browser's recognizer (`browserStt.ts`) is the only provider today. To add a streaming service or a real-time voice service, write a function with the `SttFactory` signature, return it from `pickProvider` in `stt.ts`, and update `VoicePrivacy.tsx` first, because audio would then go to that service.

**Turn-taking** is `turnController.ts`, a plain class with no React or browser calls, tested with a fake recognizer and a fake clock (`tests/live/voice-turn.test.ts`). Its rules:
- *Hands-free (default where it is dependable).* Unmute and talk, like a call; mute and the interviewer cannot hear you. Only used on desktop Chrome and Edge (`support.ts`), where continuous recognition is dependable. The interviewer waits for a pause before treating an answer as finished. The pause comes from the interview phase (longer in approach and complexity) and is stretched when the last word is "and", "because", "so"... The room's Talk bar is a Mute/Unmute switch in this mode, with a side button that reads "Interrupt" while the interviewer speaks and "Send now" when there is something unsent. The room still starts muted (nothing listens until the person unmutes, which is also when the browser asks for permission).
- *Push-to-talk (a choice, and the fallback).* Hold the button to talk and release to send. A quick tap latches listening on and a second tap sends, for touch and keyboard users. Enter on the focused button is a tap. A latched turn that hears nothing ends itself after 15 s. It is what runs in browsers where hands-free is not offered (Safari, Firefox, Opera, phones), and the Talk bar says why.
- *Stored choice.* Preferences are in `codrill:voice-prefs:v2`. The mode is written only when the person picks one, so moving the speed slider never fixes it. The old key also stored `push` for anyone who had only changed the speed, so it is read for the speed alone.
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

## Presentation panel (Live 8)

The interviewer can put one thing at a time on a **shared presentation panel**: the **Learn** tab next to Code and Whiteboard (Learning mode). It is separate from the candidate's code. The editor, whiteboard and console stay mounted while it is open (a test checks the editor is the same element afterwards), so nothing the candidate wrote is lost. It is labelled as shared, and "Back to your code" is always on screen. It is never the candidate's desktop, and nothing the interviewer shows is read back by the model.

**What can be shown** (`src/lib/live/present/`):
- *Demonstrations* (`steps.ts`, drawn by `components/live/present/Views.tsx` in SVG and React): **binary search, hash maps, linked lists (find, add, remove, reverse), recursion (factorial, Fibonacci), sorting (bubble, insertion, merge, quick) and stacks, queues and matching brackets**, plus the six earlier ones (hash lookup, sliding window, two-pointer merge, queue window, Big O, off-by-one). Each runs the real algorithm on a small input and records every step with an explanation written by us. Play, pause, back, next, reset, a scrubber and arrow keys. Nothing moves until Play is pressed. The learner can change the example with a few fixed choices.
- *Annotated code* (`codeExamples.ts`): eight hand-written Python examples with one note per line range. Each was run against a reference on random inputs when it was written.
- *Illustrations* (`public/learn/*.svg`): five original images, served from this site.
- *Videos*: thirteen curated YouTube videos from their original creators. Several of the sorting ones (the dance performances and the side-by-side animation) are wordless: they are visual, not spoken, explanations, and their descriptions say so.
- *Not built yet:* binary trees, graph traversal, dynamic programming, system design diagrams. They are listed in the library as "Not built yet", and the interviewer is never told about them, so it cannot offer or promise them.

**The model cannot make anything up.** It emits a small `present` action (`actions.ts`): `workspace` (code or whiteboard), `visual`, `video`, `image`, `code_example`, or `close`. It is parsed strictly (unknown kinds, extra fields, fields that do not belong to the kind, and ids not in the registry are rejected) and then checked against the rules for this turn (`policy.ts`). It can only carry ids from the registries and a few bounded numbers or lowercase words for the demonstrations (a bad parameter drops the parameters and the default demonstration is shown). The tool schema sent to the model advertises only `kind`, `view` and `id`, not the parameters, to keep each turn small (the server still accepts and validates them). It cannot carry HTML, script, a URL or free text, and button labels come from the registry. The server validates; the browser validates again. A dropped action does not cost the interviewer's reply.

**Rules by mode** (`policy.ts`, tested through `respondToTurn`):
- *Realistic:* no teaching material during the interview, even if the model asks, even if the candidate asks. The editor and whiteboard switch is still allowed (not during small talk). A **Keep learning** section on the summary offers the demonstrations, annotated code and videos for the problem afterwards.
- *Learning:* unprompted, only what fits the problem. When the candidate asks to explain or see an example, the whole library. The interviewer is told to prefer a demonstration to a video. The annotated example that is the answer to the current problem is never offered (it is hidden in the library until the interview ends).
- *Not while typing:* if the candidate changed their code in the last 4 s, the room does not switch tabs. It puts a dot on the Learn tab and a button in the chat.

**Curated resources** (`resources.json`, loaded and shape-checked by `resources.ts`): topic, difficulty, title, description, canonical URL, video id, attribution (author, source, licence), and availability (status, date checked, how). The model can only name an id from this file. A link is built from the stored video id, so a URL and an id cannot disagree. `npm run verify:resources` asks YouTube's oEmbed endpoint whether each video is still public and embeddable and whether its title and channel changed (it exits non-zero if a video is gone), and checks the image files exist. All 18 entries passed on 2026-12-12. The check confirms a video is available. **A person has not watched them**, and the card says so. Re-uploads of other creators' work were left out on purpose.

**Privacy.** Nothing contacts YouTube until Play is pressed: no thumbnail, no player. Then the video is shown in YouTube's own player from `youtube-nocookie.com`, in a sandboxed frame without top navigation, forms or modals, and it is removed when the tab is left, so the sound stops. YouTube then sees the IP address and browser details, like any video. The notice in `VoicePrivacy.tsx` says so. A video's sound can be picked up by an open microphone: the card says to mute first.

**Tested.** 21 step tests (every generator checked against the real algorithm: binary search agrees with a plain search for every value in and around a list, reversal and deletion keep the list a list, the recursion stack returns the right answers), 23 action and policy tests (hostile ids, markup, URLs, unregistered videos, mode gating), 7 end-to-end engine tests, and a 56-check browser suite (Chrome, a mocked interviewer): every control, the interviewer switching tabs, hostile and invented actions, no request to YouTube before Play, the sandbox, the editor surviving, the summary, a phone layout.

**Sorting and stacks/queues (Live 9).** Two more demonstrations, built the same way (a pure step generator, drawn in HTML and CSS so the text stays full size on a phone). *Sorting* runs bubble, insertion, merge and quick sort on a six-item list and counts comparisons and swaps or writes; the learner can run it on a jumbled, already-sorted or reversed list, which shows the best and worst cases the last step talks about (a test pins those: bubble does 5 comparisons on a sorted list of 6, quick sort with a last-item pivot does 15, the worst case). Merge sort shows the two halves being merged. *Stacks, queues and matching brackets* pushes, peeks and pops a stack, does the same for a queue, and checks four bracket strings with a stack (balanced, wrong order, one left open, one closed too many). Sort lists are limited to 3 to 10 items, so a run stays under about 160 steps; a longer list from the model shows the default demonstration. Tests: 17 more (every sort ends sorted on 69 arrays, swap-based sorts never lose a value in any step, the bracket checker agrees with a reference on 300 random strings, parameters, policy and the prompt), a 63-check browser suite for the two demos (every control, all four methods, the four bracket samples, the library, a 375 px phone with the largest lists, hostile parameters, Realistic mode shows nothing), and the earlier 56-check suite still passes. The tests were mutation-checked: breaking two of the algorithms on purpose makes them fail. The presentation menu in a turn is now about 780 tokens when the whole library is open and about 300 to 370 unprompted (measured as text length, not against the provider; the new items are an estimated 300 tokens of the larger figure, because the earlier size was not measured).

**Not done or not verified.** A person has not reviewed the videos. The real model was tried on one turn only (the daily token cap blocked more): asked to explain hash maps, it called the tool correctly and chose the hash-map demonstration, which passed validation and policy. But its spoken explanation said "ten buckets" while the demonstration has seven, so the prompt now tells it not to quote a demonstration's details. How often and how well it chooses to show something over a whole interview is unmeasured, and so is whether that fix works. Video sound and a live microphone were not tested together. Screen readers were not tested: the demonstrations have text alternatives (the step explanation is a live region and each picture has a description), but that is unverified with a real one. The demonstrations are Python-flavoured and use plain `snake_case` names.
