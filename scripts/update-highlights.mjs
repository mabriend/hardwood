// Adds the channel's latest videos to the list: node scripts/update-highlights.mjs <previous.json> <next.json>
// Run by .github/workflows/highlights.yml. YouTube cannot be read from a browser (no CORS).
import { readFile, writeFile } from 'node:fs/promises';
import { titleKey } from '../docs/data/highlights.js';
import { parseFeed, parsePage } from './sources.mjs';

const SOURCES = [ // one of them is enough
  ['channel page', 'https://www.youtube.com/@TheGametimeHighlights/videos', parsePage],
  ['feed', 'https://www.youtube.com/feeds/videos.xml?channel_id=UC0LrZO9wORIqn_aRJtKdgfA', parseFeed],
];
const KEEP_DAYS = 400;

async function read([name, url, parse], tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const headers = { 'accept-language': 'en-US', cookie: 'SOCS=CAI' }; // English titles, no cookie banner
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const list = parse(await res.text());
      if (!list.length) throw new Error('no videos found, the format may have changed');
      console.log(`${name}: ${list.length} videos`);
      return list;
    } catch (err) {
      if (i === tries) { console.log(`${name} unavailable: ${err.message}`); return []; }
      await new Promise((r) => setTimeout(r, 3000 * i));
    }
  }
}

/** YouTube's oEmbed service answers 200 only for public videos that other sites may play. */
async function playable(id) {
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`, { signal: AbortSignal.timeout(20000) })
    .catch((err) => ({ ok: false, status: err.message }));
  if (!res.ok) console.log(`${id} skipped for now: ${res.status}`); // checked again on the next run
  return res.ok;
}

const [previous, next] = process.argv.slice(2);
const videos = JSON.parse(await readFile(previous, 'utf8'));
const lists = await Promise.all(SOURCES.map((s) => read(s)));
if (!lists.flat().length) throw new Error('No source could be read');
let added = 0;
for (const { id, title } of lists.flatMap((l) => l.reverse())) { // oldest first: the latest upload of a game wins
  const k = titleKey(title);
  if (k && videos[k] !== id && await playable(id)) { videos[k] = id; added++; }
}
const oldest = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
const kept = Object.entries(videos).filter(([k]) => k >= oldest).sort(([a], [b]) => (a < b ? 1 : -1));
await writeFile(next, `${JSON.stringify(Object.fromEntries(kept), null, 1)}\n`);
console.log(`${added} added, ${kept.length} videos in total`);
