// The Python that judges a candidate's code. It is plain text so the same source runs in two
// places: in the browser inside Pyodide (public/pyodide-worker.js loads it) and under real
// Python in tests/live/problems.test.ts. Keeping one copy means the tests prove what players get.
//
// __codrill_run_tests(code, fn_name, tests_json) -> JSON text
// __codrill_run_script(code) -> JSON text
//
// Each test gets a fresh copy of its arguments, so a function that mutates its input can't
// poison the next test. A stuck loop can't be interrupted from inside Python; the browser side
// enforces a time limit by terminating the worker.

export const PY_HARNESS = String.raw`
import json, math, traceback, time, sys

def __codrill_equal(a, b):
    if isinstance(a, bool) or isinstance(b, bool):
        return type(a) is type(b) and a == b
    if isinstance(a, float) or isinstance(b, float):
        try:
            return math.isclose(float(a), float(b), rel_tol=1e-9, abs_tol=1e-9)
        except Exception:
            return False
    if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
        return len(a) == len(b) and all(__codrill_equal(x, y) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(__codrill_equal(a[k], b[k]) for k in a)
    return a == b

def __codrill_trace(e):
    frames = [f for f in traceback.extract_tb(e.__traceback__) if f.filename == "<solution>"]
    lines = []
    if frames:
        lines.append("Traceback (most recent call last):")
        # Runaway recursion makes thousands of identical frames; keep the ends, drop the middle.
        shown = frames if len(frames) <= 8 else frames[:3] + [None] + frames[-3:]
        for f in shown:
            if f is None:
                lines.append("  ... %d more calls ..." % (len(frames) - 6))
                continue
            lines.append("  line %d, in %s" % (f.lineno, f.name))
            if f.line:
                lines.append("    " + f.line)
    if isinstance(e, SyntaxError):
        lines.append("SyntaxError: %s (line %s)" % (e.msg, e.lineno))
    else:
        lines.append("%s: %s" % (type(e).__name__, e))
    return "\n".join(lines)[:2000]

def __codrill_show(value):
    # Shown the way Python writes it (True, None, 'text'), because that is what the candidate is typing.
    try:
        text = repr(value)
    except Exception:
        text = "<unprintable value>"
    return text if len(text) <= 300 else text[:297] + "..."

def __codrill_run_tests(code, fn_name, tests_json):
    tests = json.loads(tests_json)
    out = {"error": None, "tests": []}
    ns = {"__name__": "__candidate__"}
    try:
        exec(compile(code, "<solution>", "exec"), ns)
    except BaseException as e:
        out["error"] = __codrill_trace(e)
        return json.dumps(out)
    fn = ns.get(fn_name)
    if not callable(fn):
        out["error"] = "Define a function named %s. I could not find one." % fn_name
        return json.dumps(out)
    for i, t in enumerate(tests):
        args = json.loads(json.dumps(t["args"]))
        started = time.perf_counter()
        entry = {"index": i, "passed": False, "actual": None, "error": None, "ms": 0}
        try:
            actual = fn(*args)
            entry["actual"] = __codrill_show(actual)
            entry["passed"] = __codrill_equal(actual, t["expected"])
        except BaseException as e:
            entry["error"] = __codrill_trace(e)
        entry["ms"] = round((time.perf_counter() - started) * 1000, 2)
        out["tests"].append(entry)
    return json.dumps(out)

def __codrill_run_script(code):
    out = {"error": None}
    ns = {"__name__": "__main__"}
    try:
        exec(compile(code, "<solution>", "exec"), ns)
    except BaseException as e:
        out["error"] = __codrill_trace(e)
    return json.dumps(out)
`;
