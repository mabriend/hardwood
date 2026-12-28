// Accès aux données publiques d'ESPN, avec cache mémoire.
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const STANDINGS = 'https://site.api.espn.com/apis/v2/sports/basketball/nba/standings';
const COMMON = 'https://site.web.api.espn.com/apis/common/v3';
const NBA = `${COMMON}/sports/basketball/nba`;

export const urls = {
  scoreboard: (date) => `${SITE}/scoreboard${date ? `?dates=${date}` : ''}`,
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

const MAX_ENTRIES = 400;
const STALE_MS = 6 * 60 * 60 * 1000; // une donnée périmée vaut mieux qu'une erreur
const cache = new Map();
const pending = new Map();

/**
 * Récupère `url`, applique `transform`, et met en cache le résultat transformé.
 * `ttl` est en secondes, ou une fonction du résultat (match en cours ou terminé).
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
        throw new UpstreamError(`Source de données : HTTP ${res.status}`, missing ? 404 : 502);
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
      throw new UpstreamError('Source de données injoignable');
    } finally {
      pending.delete(url);
    }
  })();
  pending.set(url, job);
  return job;
}
