// Runs the candidate's Python inside the browser, in a Web Worker, with Pyodide (CPython compiled
// to WebAssembly) loaded from the jsDelivr CDN. Nothing the candidate writes is sent to a server
// to be executed. The page enforces a time limit by terminating this worker, so an infinite loop
// only costs the player a restart of the Python runtime, never a hung tab.
//
// Messages in:  { type: "init", harness }  { type: "tests", id, code, fn, tests }  { type: "script", id, code }
// Messages out: { type: "status", stage }  { type: "result", id, error, tests, stdout }  { type: "fatal", message }
/* global importScripts, loadPyodide */
const PYODIDE_VERSION = "0.27.7";
const BASE = "https://cdn.jsdelivr.net/pyodide/v" + PYODIDE_VERSION + "/full/";
const MAX_OUTPUT = 20000;

let py = null;
let lines = [];
let size = 0;

function push(line) {
  if (size > MAX_OUTPUT) return;
  size += line.length + 1;
  lines.push(line);
  if (size > MAX_OUTPUT) lines.push("... output cut off");
}

function take() {
  const text = lines.join("\n");
  lines = [];
  size = 0;
  return text;
}

async function init(harness) {
  try {
    postMessage({ type: "status", stage: "downloading" });
    importScripts(BASE + "pyodide.js");
    py = await loadPyodide({ indexURL: BASE });
    postMessage({ type: "status", stage: "starting" });
    py.setStdout({ batched: push });
    py.setStderr({ batched: push });
    py.setStdin({ stdin: () => undefined });
    py.runPython(harness);
    // Python's recursion limit is what turns runaway recursion into a catchable error, not a crash.
    py.runPython("import sys; sys.setrecursionlimit(2000)");
    postMessage({ type: "status", stage: "ready" });
  } catch (err) {
    postMessage({ type: "fatal", message: String(err && err.message ? err.message : err) });
  }
}

function call(name, args) {
  const fn = py.globals.get(name);
  try {
    return fn(...args);
  } finally {
    fn.destroy();
  }
}

self.onmessage = (event) => {
  const msg = event.data;
  if (msg.type === "init") {
    void init(msg.harness);
    return;
  }
  if (!py) {
    postMessage({ type: "fatal", message: "The Python runtime is not ready yet." });
    return;
  }
  try {
    lines = [];
    size = 0;
    let parsed;
    if (msg.type === "tests") {
      parsed = JSON.parse(call("__codrill_run_tests", [msg.code, msg.fn, JSON.stringify(msg.tests)]));
    } else {
      parsed = JSON.parse(call("__codrill_run_script", [msg.code]));
    }
    postMessage({ type: "result", id: msg.id, error: parsed.error || null, tests: parsed.tests || [], stdout: take() });
  } catch (err) {
    postMessage({ type: "result", id: msg.id, error: String(err && err.message ? err.message : err), tests: [], stdout: take() });
  }
};
