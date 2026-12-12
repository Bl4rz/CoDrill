"use client";

import { useEffect, useState } from "react";
import { Chunks } from "@/components/pixel/Chunks";
import type { InterviewMode, LiveProblem, RunResult } from "@/lib/live/types";
import type { RunnerStatus } from "@/lib/live/pyRunner";
import { scoreTone } from "@/lib/grade";

/** How many test cases show their inputs and expected values while the interview is in realistic mode. */
const VISIBLE_TESTS = 3;

/** A test value written the way Python writes it: True, None, "text". Tests are stored as JSON. */
function py(v: unknown): string {
  if (v === null || v === undefined) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "string") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(py).join(", ") + "]";
  if (typeof v === "object") return "{" + Object.entries(v).map(([k, x]) => JSON.stringify(k) + ": " + py(x)).join(", ") + "}";
  return String(v);
}
const show = (v: unknown) => {
  const t = py(v);
  return t.length > 160 ? t.slice(0, 157) + "..." : t;
};

export function ConsolePanel({
  problem,
  result,
  mode,
  runner,
  runnerMessage,
  running,
  onRestartRunner,
}: {
  problem: LiveProblem;
  result: RunResult | null;
  mode: InterviewMode;
  runner: RunnerStatus;
  runnerMessage: string | null;
  running: "script" | "tests" | null;
  onRestartRunner: () => void;
}) {
  const [tab, setTab] = useState<"tests" | "console">("tests");
  // A new result brings its own tab to the front: tests after a test run, console after a plain run.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follows the latest result
    if (result) setTab(result.kind === "tests" ? "tests" : "console");
  }, [result]);
  const testResults = result?.kind === "tests" ? result.tests : [];
  const passed = testResults.filter((t) => t.passed).length;
  const total = problem.tests.length;

  // After a plain run, show its output; after a test run, the tests. The tabs let you switch.
  const active = result?.kind === "script" && tab === "tests" && testResults.length === 0 ? "console" : tab;

  return (
    <section aria-label="Console and test results" className="flex h-full min-h-0 flex-col bg-ink-2">
      <div role="tablist" aria-label="Results" className="flex items-center gap-1 border-b-[3px] border-line bg-ink-3 px-2">
        {(["tests", "console"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={active === t}
            onClick={() => setTab(t)}
            className={`min-h-9 px-3 text-sm font-medium uppercase tracking-widest ${active === t ? "border-b-[3px] border-amber text-amber" : "text-mute hover:text-paper"}`}
          >
            {t === "tests" ? `Tests${result?.kind === "tests" ? ` ${passed}/${total}` : ""}` : "Console"}
          </button>
        ))}
        {running && <span className="ml-auto pr-2 text-xs text-amber">Running...</span>}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3 font-mono text-[0.8125rem] leading-relaxed" role="tabpanel">
        {runner === "failed" && (
          <div role="alert" className="mb-3 border-[3px] border-red bg-ink p-3 font-sans text-sm">
            <p>{runnerMessage ?? "The Python runtime could not start."}</p>
            <button type="button" onClick={onRestartRunner} className="mt-2 border-2 border-line px-3 py-1 hover:border-amber hover:text-amber">
              Try again
            </button>
          </div>
        )}
        {(runner === "downloading" || runner === "starting") && (
          <p className="mb-3 font-sans text-sm text-mute" role="status">
            Starting Python in your browser. The first time downloads about 10 MB. Your code runs here, not on a server.
          </p>
        )}

        {result?.timedOut && (
          <div role="alert" className="mb-3 border-[3px] border-red bg-ink p-3 font-sans text-sm">
            Your code ran for too long and was stopped. Check for a loop that never ends, then run it again.
          </div>
        )}
        {result?.error && (
          <pre className="mb-3 overflow-x-auto whitespace-pre-wrap border-[3px] border-red bg-ink p-3 text-red" role="alert">
            {result.error}
          </pre>
        )}

        {active === "tests" ? (
          result?.kind === "tests" && !result.timedOut && !result.error ? (
            <>
              <div className="mb-3 flex items-center gap-3 font-sans">
                <Chunks value={Math.round((passed / Math.max(1, total)) * 10)} tone={scoreTone((passed / Math.max(1, total)) * 100)} label={`${passed} of ${total} tests passed`} />
                <span className="shrink-0 text-sm font-bold">
                  {passed}/{total} passed
                </span>
              </div>
              <ol className="flex flex-col gap-2">
                {problem.tests.map((test, i) => {
                  const r = testResults[i];
                  const detail = mode === "learning" || i < VISIBLE_TESTS;
                  return (
                    <li key={i} className={`border-l-[3px] bg-ink px-3 py-2 ${r?.passed ? "border-green" : "border-red"}`}>
                      <p className="font-sans text-sm font-bold">
                        <span aria-hidden="true">{r?.passed ? "PASS" : "FAIL"} </span>
                        <span className="sr-only">{r?.passed ? "Passed" : "Failed"}: </span>
                        Test {i + 1}
                        {!detail && <span className="font-normal text-mute"> (hidden case)</span>}
                        {r && <span className="font-normal text-mute"> · {r.ms} ms</span>}
                      </p>
                      {detail && (
                        <div className="mt-1 break-all text-mute">
                          <p>call: {problem.functionName}({test.args.map(show).join(", ")})</p>
                          <p>expected: {show(test.expected)}</p>
                          {!r?.passed && <p className="text-paper">got: {r?.error ? "an error" : (r?.actual ?? "nothing")}</p>}
                        </div>
                      )}
                      {r?.error && detail && <pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-red">{r.error}</pre>}
                    </li>
                  );
                })}
              </ol>
            </>
          ) : (
            !result?.timedOut &&
            !result?.error && (
              <p className="font-sans text-mute">
                Press <b className="text-amber">Run tests</b> to check your function against {total} cases. <b>Run</b> just executes your file and shows what it prints.
              </p>
            )
          )
        ) : (
          <>
            {result?.stdout ? (
              <pre className="whitespace-pre-wrap break-words text-paper">{result.stdout}</pre>
            ) : (
              !result?.error && <p className="font-sans text-mute">Nothing printed yet. Use print() in your code and press Run.</p>
            )}
            {result && <p className="mt-2 text-xs text-mute">Finished in {result.ms} ms</p>}
          </>
        )}
      </div>
    </section>
  );
}
