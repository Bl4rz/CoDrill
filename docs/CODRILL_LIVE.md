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
