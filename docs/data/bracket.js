// Builds the playoff bracket from the standings and the postseason games (no network access here).
const FIRST_ROUND = [[1, 8], [4, 5], [3, 6], [2, 7]]; // top to bottom, so that neighbours meet in the next round
const ROUNDS = { RD16: 0, QTR: 1, SEMI: 2, FINAL: 3 };
const WINS = 4;

const entry = (row, wins = null) => ({ team: row.team, seed: row.seed, wins });
const winner = (m) => m?.teams.find((t) => t?.wins === WINS) || null;

/** One series: teams with their wins, and the game worth opening (live, else next, else last played). */
function toSeries(games, byId) {
  games.sort((a, b) => a.date.localeCompare(b.date));
  const wins = (id) => games.filter((g) => g.state === 'post' && [g.home, g.away].some((t) => t.id === id && t.winner)).length;
  const teams = [games[0].home.id, games[0].away.id].map((id) => entry(byId.get(id), wins(id))).sort((a, b) => a.seed - b.seed);
  const over = teams.some((t) => t.wins === WINS);
  const next = over ? null : games.find((g) => g.state === 'in') || games.find((g) => g.state === 'pre');
  return { teams, over, next: next || null, gameId: (next || games.filter((g) => g.state === 'post').at(-1) || games[0]).id };
}

export function buildBracket(rows, games, { playIn }) {
  const byId = new Map(rows.map((r) => [r.team.id, r]));
  const known = games.filter((g) => byId.has(g.home.id) && byId.has(g.away.id)); // drops "to be decided" opponents
  const found = [[], [], [], []];
  const groups = new Map();
  for (const g of known.filter((x) => x.type === 3 && x.round in ROUNDS)) {
    const k = [ROUNDS[g.round], ...[g.home.id, g.away.id].sort()].join('|');
    groups.set(k, [...(groups.get(k) || []), g]);
  }
  for (const [k, list] of groups) found[k[0]].push(toSeries(list, byId));

  const conference = (conf) => {
    const seeds = new Map(rows.filter((r) => r.conf === conf && r.seed).map((r) => [r.seed, r]));
    const mine = (s) => byId.get(s.teams[0].team.id).conf === conf;
    // Seeds 7 and 8 come out of the play-in: unknown until their series is scheduled.
    const slot = (seed) => (playIn && seed >= 7 ? { seed, label: 'Play-in' } : seeds.has(seed) ? entry(seeds.get(seed)) : null);
    const first = FIRST_ROUND.map((pair) => ({ teams: pair.map(slot) }));
    for (const s of found[0].filter(mine)) {
      const i = FIRST_ROUND.findIndex((pair) => pair.includes(s.teams[0].seed));
      if (i >= 0) first[i] = s;
    }
    const rounds = [first];
    for (const r of [1, 2]) {
      const prev = rounds[r - 1];
      rounds.push(Array.from({ length: prev.length / 2 }, (_, i) => {
        const feeders = [prev[2 * i], prev[2 * i + 1]];
        const from = (id) => feeders.findIndex((m) => m.teams.some((t) => t?.team?.id === id));
        const real = found[r].find((s) => mine(s) && s.teams.some((t) => from(t.team.id) >= 0));
        if (real) return { ...real, teams: [...real.teams].sort((a, b) => from(a.team.id) - from(b.team.id)) };
        return { teams: feeders.map((m) => { const w = winner(m); return w && { ...w, wins: null }; }) };
      }));
    }
    return rounds;
  };

  const west = conference('West'), east = conference('East');
  const isWest = (t) => byId.get(t.team.id).conf === 'West';
  const final = found[3][0]
    ? { ...found[3][0], teams: [...found[3][0].teams].sort((a, b) => isWest(b) - isWest(a)) }
    : { teams: [west[2][0], east[2][0]].map((m) => { const w = winner(m); return w && { ...w, wins: null }; }) };

  const playInGames = known.filter((g) => g.type === 5).sort((a, b) => a.date.localeCompare(b.date)).map((g) => ({
    id: g.id, conf: byId.get(g.home.id).conf, date: g.date, state: g.state,
    title: /8th seed/i.test(g.note) ? 'For the 8th seed' : /9th/i.test(g.note) ? '9th vs 10th' : /7th/i.test(g.note) ? '7th vs 8th' : 'Play-in',
    teams: [g.away, g.home].map((t) => ({ ...entry(byId.get(t.id)), score: g.state === 'pre' ? null : t.score, winner: t.winner })),
  }));
  const projectedPlayIn = playIn && !playInGames.length ? ['West', 'East'].flatMap((conf) => [[7, 8], [9, 10]].map((pair) => ({
    conf, title: `${pair[0]}th vs ${pair[1]}th`,
    teams: pair.map((s) => rows.find((r) => r.conf === conf && r.seed === s)).filter(Boolean).map((r) => entry(r)),
  }))) : [];

  return {
    started: groups.size > 0 || playInGames.length > 0,
    west, east, final, champion: winner(final)?.team || null,
    playIn: playInGames.length ? playInGames : projectedPlayIn,
    live: known.some((g) => g.state === 'in'),
  };
}
