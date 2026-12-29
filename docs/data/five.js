// Picks the five best performances of a day (no network access here).
// Rating = production + impact + clutch + opposition, all expressed in the same "points".
const MIN_MINUTES = 15;
const SLOTS = ['G', 'G', 'F', 'F', 'C'];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r1 = (v) => Math.round(v * 10) / 10 || 0;

export const slotOf = (pos = '') => (/G/.test(pos) ? 'G' : /C/.test(pos) ? 'C' : 'F');

/** Winning percentage, pulled towards .500 while few games have been played. */
export function strength(record) {
  const [w, l] = (record || '').split('-').map(Number);
  return w + l > 0 ? (w + 5) / (w + l + 10) : 0.5;
}

/** Share of win probability each player added with baskets in the 4th quarter and overtime. */
export function clutchShares(g) {
  const out = new Map();
  let before = null;
  for (const [i, home] of g.winProb) {
    const p = g.plays[i];
    if (before !== null && p.by && p.q >= 4) {
      const gain = p.team === g.home.id ? home - before : before - home;
      if (gain > 0) out.set(p.by, (out.get(p.by) || 0) + gain);
    }
    before = home;
  }
  return out;
}

function linesOf(g) {
  const clutch = clutchShares(g);
  return [[g.home, g.away], [g.away, g.home]].flatMap(([team, opp]) => (team.box?.players || []).filter((p) => !p.dnp).map((p) => {
    const raw = Object.fromEntries(team.box.names.map((n, i) => [n, p.stats[i]]));
    const n = (k) => Number(raw[k]) || 0;
    const [fgm, fga] = (raw.FG || '0-0').split('-').map(Number), [ftm, fta] = (raw.FT || '0-0').split('-').map(Number);
    // John Hollinger's Game Score: rewards efficient scoring, passing, rebounding and defence.
    const production = n('PTS') + 0.4 * fgm - 0.7 * fga - 0.4 * (fta - ftm) + 0.7 * n('OREB') + 0.3 * n('DREB')
      + n('STL') + 0.7 * n('AST') + 0.7 * n('BLK') - 0.4 * n('PF') - n('TO');
    const parts = {
      production: r1(production),
      impact: r1(0.2 * clamp(n('+/-'), -20, 20) + (team.winner ? 2 : 0)),
      clutch: r1(Math.min(6, 15 * (clutch.get(p.player.id) || 0))),
      opposition: r1(Math.max(0, production) * 0.5 * (strength(opp.record) - 0.5)),
    };
    const five = ['PTS', 'REB', 'AST', 'STL', 'BLK'].map((k) => [k, n(k)]);
    return {
      player: p.player, slot: slotOf(p.player.pos), minutes: n('MIN'), plusMinus: n('+/-'), stats: Object.fromEntries(five), fg: raw.FG,
      doubles: five.filter(([, v]) => v >= 10).length,
      parts, rating: r1(parts.production + parts.impact + parts.clutch + parts.opposition),
      won: team.winner, score: [team.score, opp.score], gameId: g.id,
      team: { id: team.id, abbr: team.abbr, short: team.short, color: team.color },
      opp: { id: opp.id, abbr: opp.abbr, short: opp.short, record: opp.record, strong: strength(opp.record) >= 0.6 },
    };
  }));
}

/** Two guards, two forwards and a center; a slot nobody can fill goes to the best player left. */
export function buildFive(games) {
  const all = games.flatMap(linesOf).filter((l) => l.minutes >= MIN_MINUTES).sort((a, b) => b.rating - a.rating || b.stats.PTS - a.stats.PTS);
  const five = [];
  const left = [...all];
  const take = (i) => { if (i >= 0) five.push(left.splice(i, 1)[0]); };
  const open = [];
  for (const slot of SLOTS) {
    const i = left.findIndex((l) => l.slot === slot);
    if (i >= 0) take(i); else open.push(slot);
  }
  for (const slot of open) if (left.length) { left[0].slot = slot; take(0); }
  return { five: five.sort((a, b) => b.rating - a.rating), next: left.slice(0, 5) };
}
