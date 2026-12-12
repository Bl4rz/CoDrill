"use client";

// The page side of the in-browser Python runner. One worker per room. It starts loading
// Pyodide in the background, and every run has a time limit: if the code is still going when
// the limit hits, the worker is terminated (the only way to stop a tight loop in WebAssembly)
// and the next run starts a fresh runtime from the browser cache.
import type { ProblemTest, RunResult, TestResult } from "./types";
import { PY_HARNESS } from "./harness";

export type RunnerStatus = "idle" | "downloading" | "starting" | "ready" | "failed";

export const SCRIPT_TIME_LIMIT_MS = 8000;
export const TEST_TIME_LIMIT_MS = 10000;
const START_TIME_LIMIT_MS = 120000;

type Listener = (status: RunnerStatus, message: string | null) => void;

interface Pending {
  resolve: (r: { error: string | null; tests: TestResult[]; stdout: string }) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class PythonRunner {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private pending = new Map<number, Pending>();
  private nextId = 1;
  private listeners = new Set<Listener>();
  status: RunnerStatus = "idle";
  message: string | null = null;

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private set(status: RunnerStatus, message: string | null = null) {
    this.status = status;
    this.message = message;
    this.listeners.forEach((l) => l(status, message));
  }

  /** Start the runtime if it isn't running. Safe to call many times. */
  start(): Promise<void> {
    if (this.ready) return this.ready;
    this.set("downloading");
    this.ready = new Promise<void>((resolve, reject) => {
      let worker: Worker;
      try {
        worker = new Worker("/pyodide-worker.js");
      } catch {
        this.ready = null;
        this.set("failed", "This browser can't run the Python runtime.");
        reject(new Error("Worker unavailable"));
        return;
      }
      this.worker = worker;
      const startTimer = setTimeout(() => {
        this.fail("Starting Python took too long. Check your connection and try again.");
        reject(new Error("start timeout"));
      }, START_TIME_LIMIT_MS);
      worker.onmessage = (event: MessageEvent) => {
        const msg = event.data as
          | { type: "status"; stage: "downloading" | "starting" | "ready" }
          | { type: "fatal"; message: string }
          | { type: "result"; id: number; error: string | null; tests: TestResult[]; stdout: string };
        if (msg.type === "status") {
          this.set(msg.stage);
          if (msg.stage === "ready") {
            clearTimeout(startTimer);
            resolve();
          }
        } else if (msg.type === "fatal") {
          clearTimeout(startTimer);
          this.fail("Python couldn't start: " + msg.message);
          reject(new Error(msg.message));
        } else if (msg.type === "result") {
          const p = this.pending.get(msg.id);
          if (!p) return;
          clearTimeout(p.timer);
          this.pending.delete(msg.id);
          p.resolve({ error: msg.error, tests: msg.tests, stdout: msg.stdout });
        }
      };
      worker.onerror = () => {
        clearTimeout(startTimer);
        this.fail("The Python runtime crashed.");
        reject(new Error("worker error"));
      };
      worker.postMessage({ type: "init", harness: PY_HARNESS });
    });
    // Rejections are reported through status; nobody should see an unhandled one.
    this.ready.catch(() => {});
    return this.ready;
  }

  private fail(message: string) {
    this.teardown(new Error(message));
    this.set("failed", message);
  }

  private teardown(reason: Error) {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    for (const [, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(reason);
    }
    this.pending.clear();
  }

  /** Retry after a failure or a killed run. */
  restart() {
    this.teardown(new Error("Restarted."));
    this.set("idle");
    return this.start();
  }

  private async exec(message: Record<string, unknown>, limitMs: number): Promise<{ error: string | null; tests: TestResult[]; stdout: string; timedOut: boolean }> {
    await this.start();
    const worker = this.worker;
    if (!worker) throw new Error("Python is not running.");
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        // Terminating is the only way to stop a loop. The next run restarts the runtime.
        this.teardown(new Error("Time limit"));
        this.set("idle");
        resolve({ error: null, tests: [], stdout: "", timedOut: true });
      }, limitMs);
      this.pending.set(id, {
        timer,
        reject,
        resolve: (r) => resolve({ ...r, timedOut: false }),
      });
      worker.postMessage({ ...message, id });
    });
  }

  async runScript(code: string): Promise<RunResult> {
    const started = performance.now();
    const r = await this.exec({ type: "script", code }, SCRIPT_TIME_LIMIT_MS);
    return {
      kind: "script",
      ok: !r.timedOut && !r.error,
      stdout: r.stdout,
      error: r.timedOut ? null : r.error,
      timedOut: r.timedOut,
      tests: [],
      ms: Math.round(performance.now() - started),
      at: Date.now(),
    };
  }

  async runTests(code: string, functionName: string, tests: ProblemTest[]): Promise<RunResult> {
    const started = performance.now();
    const r = await this.exec({ type: "tests", code, fn: functionName, tests }, TEST_TIME_LIMIT_MS);
    const ok = !r.timedOut && !r.error && r.tests.length === tests.length && r.tests.every((t) => t.passed);
    return {
      kind: "tests",
      ok,
      stdout: r.stdout,
      error: r.timedOut ? null : r.error,
      timedOut: r.timedOut,
      tests: r.tests,
      ms: Math.round(performance.now() - started),
      at: Date.now(),
    };
  }

  /** Stop everything. The runner can be started again afterwards (React may unmount and remount a component). */
  dispose() {
    this.teardown(new Error("The runner was closed."));
    this.status = "idle";
    this.message = null;
    this.listeners.clear();
  }
}
