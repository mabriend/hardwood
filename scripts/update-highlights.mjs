// Adds the channel's latest videos to the list: node scripts/update-highlights.mjs <previous.json> <next.json>
// Run by .github/workflows/highlights.yml. YouTube's feed cannot be read from a browser (no CORS).
import { readFile, writeFile } from 'node:fs/promises';
import { titleKey } from '../docs/data/highlights.js';

const FEED = 'https://www.youtube.com/feeds/videos.xml?channel_id=UC0LrZO9wORIqn_aRJtKdgfA'; // @TheGametimeHighlights
const KEEP_DAYS = 400;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

async function readFeed(tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(FEED, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`YouTube feed: HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      if (i === tries) throw err;
      await new Promise((r) => setTimeout(r, 5000 * i));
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
const entries = (await readFeed()).split('<entry>').slice(1);
if (!entries.length) throw new Error('YouTube feed: no entries, the format may have changed');
let added = 0;
for (const e of entries.reverse()) {
  const id = /<yt:videoId>([\w-]{11})</.exec(e)?.[1];
  const title = /<title>(.*?)<\/title>/.exec(e)?.[1].replace(/&(amp|lt|gt|quot|#39);/g, (_, x) => ENTITIES[x]);
  const k = id && title && titleKey(title);
  if (k && videos[k] !== id && await playable(id)) { videos[k] = id; added++; }
}
const oldest = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
const kept = Object.entries(videos).filter(([k]) => k >= oldest).sort(([a], [b]) => (a < b ? 1 : -1));
await writeFile(next, `${JSON.stringify(Object.fromEntries(kept), null, 1)}\n`);
console.log(`${added} added, ${kept.length} videos in total`);
