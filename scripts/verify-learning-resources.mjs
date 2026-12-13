// Re-checks every entry in src/lib/live/present/resources.json:
//  - a video: YouTube's oEmbed endpoint answers 200 (the video exists, is public and allows embedding), and its title
//    and channel still match what is stored. A change is reported, so a person can look at it.
//  - an image: the file exists under public/.
// Run it before a release, or on a schedule:  npm run verify:resources
// It only asks YouTube about public video ids. It sends nothing about any user.
import { readFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(root, "src/lib/live/present/resources.json");
const { resources } = JSON.parse(await readFile(file, "utf8"));

let bad = 0;
let drift = 0;
for (const r of resources) {
  if (r.kind === "video") {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(r.url)}&format=json`;
    let res;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    } catch (e) {
      console.log(`?? ${r.id}: could not reach YouTube (${e.name}). Not counted as a failure.`);
      continue;
    }
    if (res.status !== 200) {
      bad++;
      console.log(`FAIL ${r.id}: oEmbed answered ${res.status} (${res.status === 401 || res.status === 403 ? "embedding is off" : res.status === 404 ? "video is gone or private" : "unexpected"}). Set its availability.status to "unavailable".`);
      continue;
    }
    const d = await res.json();
    const changed = d.title !== r.verifiedTitle || d.author_name !== r.attribution.author;
    if (changed) {
      drift++;
      console.log(`CHANGED ${r.id}: now "${d.title}" by ${d.author_name}. Stored: "${r.verifiedTitle}" by ${r.attribution.author}. Review before keeping it.`);
    } else console.log(`ok   ${r.id}`);
  } else {
    try {
      await access(path.join(root, "public", r.src));
      console.log(`ok   ${r.id}`);
    } catch {
      bad++;
      console.log(`FAIL ${r.id}: ${r.src} is missing from public/`);
    }
  }
}
console.log(`\n${resources.length} entries, ${bad} failed, ${drift} changed.`);
process.exit(bad ? 1 : 0);
