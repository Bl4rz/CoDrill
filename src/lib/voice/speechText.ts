// Writing and speaking are different. A reply that reads well ("O(n log n)", `two_sum`, "7/7") sounds like a
// robot when a voice reads it character by character. This rewrites the text for the ear only: the chat and
// subtitles keep the original. Pure, so it is tested.

const NUMBER_WORDS: Record<string, string> = { "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten" };
const say = (n: string) => NUMBER_WORDS[n] ?? n;

export function prepareForSpeech(input: string): string {
  let t = input;
  // Code and markdown are not read out.
  t = t.replace(/```[\s\S]*?```/g, " the code on your screen ");
  t = t.replace(/`([^`]+)`/g, "$1");
  t = t.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  t = t.replace(/^[\s>*#-]+/gm, "").replace(/[*#>]+/g, "");

  // Big-O: "O(n log n)" is spoken "O of n log n".
  t = t.replace(/\bO\(\s*1\s*\)/g, "O of one");
  t = t.replace(/\bO\(\s*n\s*\^\s*2\s*\)/gi, "O of n squared");
  t = t.replace(/\bO\(\s*n\s*\*\*\s*2\s*\)/gi, "O of n squared");
  t = t.replace(/\bO\(\s*n\s*\^\s*3\s*\)/gi, "O of n cubed");
  t = t.replace(/\bO\(\s*log\s*n\s*\)/gi, "O of log n");
  t = t.replace(/\bO\(\s*n\s*log\s*n\s*\)/gi, "O of n log n");
  t = t.replace(/\bO\(\s*([^()]{1,24})\s*\)/g, "O of $1");

  // Counts: "7/7 tests" is "7 of 7 tests".
  t = t.replace(/\b(\d{1,3})\s*\/\s*(\d{1,3})\b/g, (_m, a: string, b: string) => `${say(a)} of ${say(b)}`);

  // Names written with underscores or camelCase are spoken as words.
  t = t.replace(/\b([a-z]+(?:_[a-z0-9]+)+)\b/g, (m) => m.replace(/_/g, " "));
  t = t.replace(/\b([a-z]+)([A-Z][a-z]+(?:[A-Z][a-z]+)*)\b/g, (_m, a: string, b: string) => `${a} ${b.replace(/([A-Z])/g, " $1").trim().toLowerCase()}`);

  // Abbreviations a voice would spell out or stumble on.
  t = t.replace(/\be\.g\./gi, "for example").replace(/\bi\.e\./gi, "that is").replace(/\betc\./gi, "and so on").replace(/\bvs\.?(?=\s)/gi, "versus");
  t = t.replace(/\bDS\b/g, "data structure");
  t = t.replace(/\s*->\s*/g, " to ").replace(/\s*=>\s*/g, " gives ");
  t = t.replace(/(\w)\s*==\s*(\w)/g, "$1 equals $2");
  t = t.replace(/\s*[—–]\s*/g, ", ");
  t = t.replace(/\s*\(\s*/g, ", ").replace(/\s*\)\s*/g, ", ").replace(/,\s*,/g, ",").replace(/,\s*([.!?])/g, "$1");
  t = t.replace(/\s*\/\s*/g, " or ");

  return t.replace(/\s+/g, " ").trim();
}
