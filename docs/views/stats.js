import { html, api, logo, face, playerLink, teamLink, seg, seasonSelect, link, n0, n1, signed, empty } from '../lib.js';

const LABELS = {
  avgPoints: 'Points', avgRebounds: 'Rebounds', avgAssists: 'Assists', avgSteals: 'Steals', avgBlocks: 'Blocks',
  avgThreePointFieldGoalsMade: '3-pointers made', fieldGoalPct: 'Field goal %', threePointFieldGoalPct: '3-point %', freeThrowPct: 'Free throw %',
};
const COLS = [
  ['gamesPlayed', 'GP', 'Games played', n0], ['avgMinutes', 'MIN', 'Minutes'], ['avgPoints', 'PTS', 'Points'], ['avgRebounds', 'REB', 'Rebounds'],
  ['avgAssists', 'AST', 'Assists'], ['avgSteals', 'STL', 'Steals'], ['avgBlocks', 'BLK', 'Blocks'], ['avgTurnovers', 'TO', 'Turnovers'],
  ['fieldGoalPct', 'FG%', 'Field goal percentage'], ['avgThreePointFieldGoalsMade', '3PM', '3-pointers made per game'], ['threePointFieldGoalPct', '3P%', '3-point percentage'],
  ['freeThrowPct', 'FT%', 'Free throw percentage'], ['doubleDouble', 'DD', 'Double-doubles', n0], ['tripleDouble', 'TD', 'Triple-doubles', n0],
];
const TEAM_COLS = [
  ['avgPoints', 'PTS', 'Points scored'], ['oppPoints', 'OPP', 'Points allowed'], ['diff', 'DIFF', 'Point differential', signed], ...COLS.filter(([k]) =>
    ['avgRebounds', 'avgAssists', 'avgSteals', 'avgBlocks', 'avgTurnovers', 'fieldGoalPct', 'avgThreePointFieldGoalsMade', 'threePointFieldGoalPct', 'freeThrowPct'].includes(k)),
];
const VIEWS = [['leaders', 'Leaders'], ['players', 'Players'], ['teams', 'Teams']];

export default async function stats(_, params) {
  const p = Object.fromEntries(params);
  const view = VIEWS.some(([k]) => k === p.view) ? p.view : 'leaders';
  const type = p.phase === 'playoffs' ? 3 : '';
  const base = { season: p.season, phase: p.phase };
  const q = new URLSearchParams();
  if (p.season) q.set('season', p.season);
  if (type) q.set('type', type);
  const cols = view === 'teams' ? TEAM_COLS : COLS;
  const sort = cols.some(([k]) => k === p.sort) ? p.sort : 'avgPoints';
  const asc = p.dir === 'asc';
  if (view === 'players') { q.set('sort', sort); q.set('dir', asc ? 'asc' : 'desc'); q.set('page', p.page || 1); }

  const route = { leaders: 'leaders', players: 'players', teams: 'teamstats' }[view];
  const none = view === 'leaders' ? [] : { rows: [] };
  const [meta, data] = await Promise.all([
    api('standings'),
    api(`${route}?${q}`).catch((e) => { if (e.status === 404) return none; throw e; }),
  ]);

  const th = ([k, short, long]) => {
    const on = k === sort;
    return html`<th class="${on ? 'sorted' : ''}" aria-sort="${on ? (asc ? 'ascending' : 'descending') : 'none'}"><a href="${link('stats', { view: view, ...base, sort: k, dir: on && !asc ? 'asc' : '' })}" title="${long}">${short}${on && (asc ? ' ↑' : ' ↓')}</a></th>`;
  };
  const tds = (s) => cols.map(([k, , , f = n1]) => html`<td class="${k === sort ? 'strong' : ''}">${f(s[k])}</td>`);
  let content;

  if (view === 'leaders') {
    const full = data.filter((c) => c.rows.length);
    content = full.length ? html`<div class="leaders">${full.map(({ stat, rows }) => html`<section class="panel"><h2>${LABELS[stat]}<a href="${link('stats', { view: 'players', ...base, sort: stat })}">View all</a></h2>
      <ol class="lead">${rows.map((r, i) => html`<li class="${i === 0 ? 'first' : ''}">${face(r.player, i ? 36 : 64)}<span>${playerLink(r.player)}<small>${r.team.abbr}</small></span><b>${n1(r.value)}${/Pct/.test(stat) && '%'}</b></li>`)}</ol></section>`)}</div>`
      : empty('No stats for this period.');
  } else if (!data.rows.length) {
    content = empty('No stats for this period.');
  } else if (view === 'players') {
    const from = (data.page - 1) * 25;
    const pg = (n) => link('stats', { ...p, page: n });
    content = html`<section class="panel flush"><div class="scroll" tabindex="0" id="players"><table><thead><tr><th class="stick">Player</th>${cols.map(th)}</tr></thead>
      <tbody>${data.rows.map((r, i) => html`<tr><th class="stick" scope="row"><span class="tm"><i class="rk">${from + i + 1}</i>${face(r.player, 30)}<span>${playerLink(r.player, r.player.short)}<small>${r.team.abbr}</small></span></span></th>${tds(r.stats)}</tr>`)}</tbody></table></div></section>
      <div class="pager">${data.page > 1 ? html`<a class="btn" href="${pg(data.page - 1)}">Previous</a>` : html`<span></span>`}<span>Page ${data.page} of ${data.pages}</span>${data.page < data.pages ? html`<a class="btn" href="${pg(data.page + 1)}">Next</a>` : html`<span></span>`}</div>
      <p class="hint">Per-game averages. Only players with enough playing time to qualify are listed.</p>`;
  } else {
    const rows = [...data.rows].sort((a, b) => (asc ? 1 : -1) * ((a.stats[sort] ?? 0) - (b.stats[sort] ?? 0)));
    content = html`<section class="panel flush"><div class="scroll" tabindex="0" id="teams"><table><thead><tr><th class="stick">Team</th>${cols.map(th)}</tr></thead>
      <tbody>${rows.map((r, i) => html`<tr><th class="stick" scope="row"><span class="tm"><i class="rk">${i + 1}</i>${logo(r.team.abbr, 24)}${teamLink(r.team)}</span></th>${tds(r.stats)}</tr>`)}</tbody></table></div></section><p class="hint">Per-game averages.</p>`;
  }

  return {
    title: 'Stats',
    body: html`<div class="head"><h1>Stats</h1><div class="controls">
      ${seg('View', VIEWS.map(([k, l]) => [link('stats', { view: k, ...base }), l, k === view]))}
      ${seasonSelect(meta.seasons, p.season || meta.season)}
      <label class="field"><span>Phase</span><select data-param="phase"><option value="">Regular season</option><option value="playoffs" ${type ? html`selected` : ''}>Playoffs</option></select></label></div></div>${content}`,
    mount(root) {
      // On small screens, bring the sorted column into view.
      const box = root.querySelector('.scroll'), col = box?.querySelector('.sorted');
      if (col && col.offsetLeft + col.offsetWidth > box.clientWidth) box.scrollLeft = col.offsetLeft + col.offsetWidth - box.clientWidth + 8;
    },
  };
}
