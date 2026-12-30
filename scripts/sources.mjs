// Two independent ways to list the channel's latest videos, as [{ id, title }], newest first.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

/** The RSS feed: 15 videos, a stable format, but YouTube sometimes takes it down for hours. */
export const parseFeed = (xml) => xml.split('<entry>').slice(1).map((e) => ({
  id: /<yt:videoId>([\w-]{11})</.exec(e)?.[1],
  title: /<title>(.*?)<\/title>/.exec(e)?.[1].replace(/&(amp|lt|gt|quot|#39);/g, (_, x) => ENTITIES[x]),
})).filter((v) => v.id && v.title);

/** The channel's page: 30 videos, but its undocumented format may change without notice. */
export function parsePage(page) {
  const data = /var ytInitialData = (\{.*?\});<\/script>/s.exec(page)?.[1];
  const found = [];
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    const a = o.lockupViewModel, b = o.videoRenderer;
    if (a) found.push({ id: a.contentId, title: a.metadata?.lockupMetadataViewModel?.title?.content });
    if (b) found.push({ id: b.videoId, title: b.title?.runs?.[0]?.text });
    Object.values(o).forEach(walk);
  })(data ? JSON.parse(data) : null);
  return found.filter((v) => /^[\w-]{11}$/.test(v.id) && v.title);
}
