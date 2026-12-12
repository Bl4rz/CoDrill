// Reference solutions for the Codrill Live problem bank. Server and tests only: never import this
// from a component, or the answers ship to the browser.

export const SOLUTIONS: Record<string, string> = {
  "algo-two-sum": `def two_sum(nums, target):
    seen = {}
    for i, n in enumerate(nums):
        if target - n in seen:
            return [seen[target - n], i]
        seen[n] = i
    return []
`,
  "algo-longest-unique": `def longest_unique_substring(s):
    last = {}
    start = 0
    best = 0
    for i, ch in enumerate(s):
        if ch in last and last[ch] >= start:
            start = last[ch] + 1
        last[ch] = i
        best = max(best, i - start + 1)
    return best
`,
  "algo-min-window": `def min_window(s, t):
    if not t:
        return ""
    need = {}
    for ch in t:
        need[ch] = need.get(ch, 0) + 1
    missing = len(t)
    best = (0, 0)
    best_len = float("inf")
    left = 0
    for right, ch in enumerate(s):
        if need.get(ch, 0) > 0:
            missing -= 1
        need[ch] = need.get(ch, 0) - 1
        while missing == 0:
            if right - left + 1 < best_len:
                best_len = right - left + 1
                best = (left, right + 1)
            need[s[left]] += 1
            if need[s[left]] > 0:
                missing += 1
            left += 1
    return s[best[0]:best[1]] if best_len != float("inf") else ""
`,
  "debug-moving-average": `def moving_average(nums, k):
    result = []
    for i in range(len(nums) - k + 1):
        window = nums[i:i + k]
        result.append(sum(window) / k)
    return result
`,
  "debug-merge-sorted": `def merge_sorted(a, b):
    merged = []
    i = j = 0
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            merged.append(a[i])
            i += 1
        else:
            merged.append(b[j])
            j += 1
    merged.extend(a[i:])
    merged.extend(b[j:])
    return merged
`,
  "debug-top-k": `def top_k_frequent(words, k):
    counts = {}
    for word in words:
        counts[word] = counts.get(word, 0) + 1
    ordered = sorted(counts, key=lambda w: (-counts[w], w))
    return ordered[:k]
`,
  "practical-phone": `def normalize_phone(raw):
    digits = "".join(ch for ch in raw if ch.isdigit())
    if len(digits) == 11 and digits[0] == "1":
        digits = digits[1:]
    if len(digits) != 10:
        return "invalid"
    return f"({digits[:3]}) {digits[3:6]}-{digits[6:]}"
`,
  "practical-logs": `def summarize_logs(lines):
    counts = {}
    errors = []
    for line in lines:
        parts = line.split(None, 2)
        if len(parts) < 3:
            continue
        level, message = parts[1], parts[2].strip()
        if level not in ("INFO", "WARN", "ERROR"):
            continue
        counts[level] = counts.get(level, 0) + 1
        if level == "ERROR":
            errors.append(message)
    return {"counts": counts, "errors": errors}
`,
  "practical-rate-limit": `from collections import deque


def rate_limit(requests, limit, window):
    allowed = deque()
    result = []
    for t in requests:
        while allowed and allowed[0] <= t - window:
            allowed.popleft()
        if len(allowed) < limit:
            allowed.append(t)
            result.append(True)
        else:
            result.append(False)
    return result
`,
};
