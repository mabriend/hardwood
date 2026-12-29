import { cached, urls, UpstreamError } from './espn.js';
import * as t from './transform.js';
import { buildBracket } from './bracket.js';
import { buildFive } from './five.js';

const MIN = 60;
const HOUR = 3600;

export const SORTS = {
  avgPoints: 'offensive', avgRebounds: 'general', avgAssists: 'offensive', avgSteals: 'defensive', avgBlocks: 'defensive',
  avgTurnovers: 'offensive', avgMinutes: 'general', gamesPlayed: 'general', fieldGoalPct: 'offensive',
  threePointFieldGoalPct: 'offensive', freeThrowPct: 'offensive', avgThreePointFieldGoalsMade: 'offensive',
  doubleDouble: 'general', tripleDouble: 'general',
};
const LEADERS = ['avgPoints', 'avgRebounds', 'avgAssists', 'avgSteals', 'avgBlocks', 'avgThreePointFieldGoalsMade',
  'fieldGoalPct', 'threePointFieldGoalPct', 'freeThrowPct'];

const bad = (msg) => new UpstreamError(msg, 400);
function param(q, name, re, fallback) {
  const v = q.get(name);
  if (v === null || v === '') return fallback;
  if (!re.test(v)) throw bad(`Invalid parameter "${name}"`);
  return v;
}
const season = (q) => param(q, 'season', /^(19|20)\d\d$/);
const type = (q) => param(q, 'type', /^[23]$/);

const scoresTtl = (v) => {
  if (v.games.some((g) => g.status.state === 'in')) return 10;
  const next = v.games.filter((g) => g.status.state === 'pre').map((g) => Date.parse(g.date) - Date.now());
  if (!next.length) return 5 * MIN;
  return Math.min(...next) < 10 * MIN * 1000 ? 15 : 2 * MIN;
};

const playersOf = (opts) => cached(urls.players(opts), 10 * MIN, t.players);
/** A failing secondary source must not take the whole page down. */
const optional = (promise, fallback) => promise.catch((err) => {
  console.error('[api] secondary source unavailable:', err.message);
  return fallback;
});

const game = (id) => cached(urls.summary(id), (g) =>
  g.status.state === 'in' ? 10 : g.status.state === 'post' ? 10 * MIN : 1 * MIN, t.game);
const scoresOf = (date) => cached(urls.scoreboard(date), scoresTtl, t.scoreboard);

/** Best performances of a day; without a date, of the latest day with a finished game. */
async function five(q) {
  const asked = param(q, 'date', /^\d{8}$/);
  const isPlayed = (g) => g.status.state === 'post' && !/POSTPONED|CANCELED/.test(g.status.name);
  let day = asked, board = await scoresOf(asked);
  day ||= board.date?.replaceAll('-', '');
  for (let back = 0; !asked && day && back < 7 && !board.games.some(isPlayed); back++) {
    const d = new Date(Date.UTC(day.slice(0, 4), day.slice(4, 6) - 1, day.slice(6) - 1));
    day = d.toISOString().slice(0, 10).replaceAll('-', '');
    board = await scoresOf(day);
  }
  const played = board.games.filter(isPlayed);
  const games = (await Promise.all(played.map((g) => optional(game(g.id), null)))).filter(Boolean);
  const count = (state) => board.games.filter((g) => g.status.state === state).length;
  return { day, played: played.length, missing: played.length - games.length, live: count('in'), toCome: count('pre'), ...buildFive(games) };
}

const monthTtl = (games) => (games.some((g) => g.state === 'in') ? 30 : games.some((g) => g.state === 'pre') ? 5 * MIN : HOUR);

async function bracket(q) {
  const st = await cached(urls.standings(season(q)), 5 * MIN, t.standings);
  const year = Number(season(q)) || st.season;
  const info = st.seasons.find((s) => s.year === year) || {};
  const from = Date.parse(info.playIn || info.playoffs), to = Date.parse(info.end);
  const months = [];
  if (from <= Date.now()) { // before that there is nothing to download, only a projection to show
    for (let d = new Date(from); d <= to && months.length < 6; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
      if (d - Date.now() < 31 * 24 * HOUR * 1000) months.push(`${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
    }
  }
  const games = (await Promise.all(months.map((m) => cached(urls.month(m), monthTtl, t.postseason)))).flat();
  const built = buildBracket(st.rows, games, { playIn: year >= 2021 });
  // A finished season without any game on record (before 2004) must not pass for a projection.
  return { season: year, seasons: st.seasons, available: built.started || !(to < Date.now()), ...built };
}

const routes = [
  [/^scores$/, (q) => scoresOf(param(q, 'date', /^\d{8}$/))],
  [/^game\/(\d+)$/, (q, id) => game(id)],
  [/^five$/, five],
  [/^standings$/, (q) => cached(urls.standings(season(q)), 5 * MIN, t.standings)],
  [/^bracket$/, bracket],
  [/^players$/, (q) => {
    const sort = param(q, 'sort', /^\w+$/, 'avgPoints');
    if (!Object.hasOwn(SORTS, sort)) throw bad('Unknown sort');
    return playersOf({
      sort: `${SORTS[sort]}.${sort}`,
      dir: param(q, 'dir', /^(asc|desc)$/, 'desc'),
      page: param(q, 'page', /^[1-9]\d{0,2}$/, '1'),
      limit: 25, season: season(q), type: type(q),
    });
  }],
  [/^leaders$/, async (q) => {
    const opts = { dir: 'desc', page: 1, limit: 5, season: season(q), type: type(q) };
    return Promise.all(LEADERS.map(async (stat) => {
      const r = await playersOf({ ...opts, sort: `${SORTS[stat]}.${stat}` });
      return { stat, rows: r.rows.map((x) => ({ player: x.player, team: x.team, value: x.stats[stat] })) };
    }));
  }],
  [/^mvp$/, async () => {
    const top = await playersOf({ sort: 'offensive.avgPoints', dir: 'desc', page: 1, limit: 50 });
    const race = await cached(urls.futures(top.season), 30 * MIN, t.mvpRace);
    const rows = await Promise.all(race.slice(0, 10).map(async (r) => {
      const known = top.rows.find((x) => x.player.id === r.id);
      if (known) return { ...r, ...known };
      // Outside the top scorers: fall back to the player's own page.
      const a = await optional(cached(urls.athlete(r.id), 10 * MIN, t.athlete), null);
      return a && { ...r, player: { id: a.id, name: a.name }, team: a.team, stats: Object.fromEntries(a.summary.map((s) => [s.name, Number(s.value)])) };
    }));
    return { seasonLabel: top.seasonLabel, rows: rows.filter(Boolean) };
  }],
  // Game key -> YouTube id. Without the list, the highlights buttons simply do not show.
  [/^highlights$/, () => optional(cached(urls.highlights(), 5 * MIN), {})],
  [/^teamstats$/, (q) => cached(urls.teamStats(season(q), type(q)), 10 * MIN, t.teamStats)],
  [/^team\/(\d{1,3})$/, async (q, id) => {
    const [r, s, i] = await Promise.all([
      cached(urls.roster(id), HOUR, t.roster),
      optional(cached(urls.schedule(id), 5 * MIN, t.schedule), []),
      optional(cached(urls.injuries(), 10 * MIN, t.injuries), []),
    ]);
    return { ...r, schedule: s, injuries: i.find((x) => x.team.id === id)?.list || [] };
  }],
  [/^player\/(\d+)$/, async (q, id) => {
    const [a, s, l] = await Promise.all([
      cached(urls.athlete(id), 10 * MIN, t.athlete),
      optional(cached(urls.athleteStats(id), HOUR, t.athleteStats), { names: [], seasons: [], career: [] }),
      optional(cached(urls.athleteLog(id), 10 * MIN, t.athleteLog), { names: [], games: [] }),
    ]);
    return { ...a, career: s, log: l };
  }],
  [/^injuries$/, () => cached(urls.injuries(), 10 * MIN, t.injuries)],
  [/^news$/, () => cached(urls.news(), 5 * MIN, t.news)],
  [/^search$/, (q) => {
    const term = (q.get('q') || '').trim().slice(0, 50);
    if (term.length < 2) return [];
    return cached(urls.search(term), HOUR, t.search);
  }],
];

export async function handleApi(path, query) {
  for (const [re, fn] of routes) {
    const m = path.match(re);
    if (m) return fn(query, ...m.slice(1));
  }
  throw new UpstreamError('Unknown route', 404);
}
