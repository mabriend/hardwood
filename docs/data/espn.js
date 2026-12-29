// Access to ESPN's public data, straight from the browser, with an in-memory cache.
// Browsers are only allowed on site.web.api.espn.com; site.api.espn.com refuses them (CORS).
const SITE = 'https://site.web.api.espn.com/apis/site/v2/sports/basketball/nba';
const STANDINGS = 'https://site.web.api.espn.com/apis/v2/sports/basketball/nba/standings';
const COMMON = 'https://site.web.api.espn.com/apis/common/v3';
const CORE = 'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba';
const NBA = `${COMMON}/sports/basketball/nba`;

export const urls = {
  scoreboard: (date) => `${SITE}/scoreboard${date ? `?dates=${date}` : ''}`,
  month: (yyyymm) => `${SITE}/scoreboard?dates=${yyyymm}&limit=300`,
  summary: (id) => `${SITE}/summary?event=${id}`,
  standings: (season) => `${STANDINGS}?level=3${season ? `&season=${season}` : ''}`,
  players: ({ sort, dir, page, limit, season, type }) =>
    `${NBA}/statistics/byathlete?sort=${sort}:${dir}&page=${page}&limit=${limit}` +
    (season ? `&season=${season}` : '') + (type ? `&seasontype=${type}` : ''),
  teamStats: (season, type) =>
    `${NBA}/statistics/byteam?limit=30` + (season ? `&season=${season}` : '') + (type ? `&seasontype=${type}` : ''),
  roster: (id) => `${SITE}/teams/${id}/roster`,
  schedule: (id) => `${SITE}/teams/${id}/schedule`,
  athlete: (id) => `${NBA}/athletes/${id}`,
  athleteStats: (id) => `${NBA}/athletes/${id}/stats`,
  athleteLog: (id) => `${NBA}/athletes/${id}/gamelog`,
  futures: (season) => `${CORE}/seasons/${season}/futures?limit=100`,
  highlights: () => 'https://raw.githubusercontent.com/mabriend/hardwood/highlights/highlights.json',
  injuries: () => `${SITE}/injuries`,
  news: () => `${SITE}/news?limit=30`,
  search: (q) => `${COMMON}/search?query=${encodeURIComponent(q)}&limit=12&type=player&sport=basketball&league=nba`,
};

export class UpstreamError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

const MAX_ENTRIES = 60;
const STALE_MS = 10 * 60 * 1000; // during a short outage, slightly stale data beats an error
const cache = new Map();
const pending = new Map();

/**
 * Fetches `url`, applies `transform` and caches the transformed result.
 * `ttl` is in seconds, or a function of the result (live or finished game).
 */
export async function cached(url, ttl, transform = (x) => x) {
  const hit = cache.get(url);
  if (hit && hit.expires > Date.now()) return hit.value;
  if (pending.has(url)) return pending.get(url);

  const job = (async () => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) {
        const missing = res.status === 404 || res.status === 400;
        throw new UpstreamError(`Data source: HTTP ${res.status}`, missing ? 404 : 502);
      }
      const value = transform(await res.json());
      const seconds = typeof ttl === 'function' ? ttl(value) : ttl;
      cache.delete(url);
      cache.set(url, { value, expires: Date.now() + seconds * 1000 });
      if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
      return value;
    } catch (err) {
      if (hit && err.status !== 404 && hit.expires + STALE_MS > Date.now()) return hit.value;
      if (err instanceof UpstreamError) throw err;
      console.error(`[espn] ${url}`, err);
      throw new UpstreamError('Unable to connect. Check your network.');
    } finally {
      pending.delete(url);
    }
  })();
  pending.set(url, job);
  return job;
}
