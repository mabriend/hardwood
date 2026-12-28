import { html, api, logo, face, playerLink, teamLink, seg, seasonSelect, link, n0, n1, signed, empty } from '../lib.js';

const LABELS = {
  avgPoints: 'Points', avgRebounds: 'Rebonds', avgAssists: 'Passes décisives', avgSteals: 'Interceptions', avgBlocks: 'Contres',
  avgThreePointFieldGoalsMade: 'Paniers à 3 points', fieldGoalPct: 'Adresse aux tirs', threePointFieldGoalPct: 'Adresse à 3 points', freeThrowPct: 'Adresse aux lancers francs',
};
const COLS = [
  ['gamesPlayed', 'MJ', 'Matchs joués', n0], ['avgMinutes', 'MIN', 'Minutes'], ['avgPoints', 'PTS', 'Points'], ['avgRebounds', 'REB', 'Rebonds'],
  ['avgAssists', 'PD', 'Passes décisives'], ['avgSteals', 'INT', 'Interceptions'], ['avgBlocks', 'CTR', 'Contres'], ['avgTurnovers', 'BP', 'Balles perdues'],
  ['fieldGoalPct', 'TIRS %', 'Adresse aux tirs'], ['avgThreePointFieldGoalsMade', '3PTS', 'Paniers à 3 points par match'], ['threePointFieldGoalPct', '3PTS %', 'Adresse à 3 points'],
  ['freeThrowPct', 'LF %', 'Adresse aux lancers francs'], ['doubleDouble', 'DD', 'Doubles-doubles', n0], ['tripleDouble', 'TD', 'Triples-doubles', n0],
];
const TEAM_COLS = [
  ['avgPoints', 'PTS', 'Points marqués'], ['oppPoints', 'PE', 'Points encaissés'], ['diff', 'DIFF', 'Différence', signed], ...COLS.filter(([k]) =>
    ['avgRebounds', 'avgAssists', 'avgSteals', 'avgBlocks', 'avgTurnovers', 'fieldGoalPct', 'avgThreePointFieldGoalsMade', 'threePointFieldGoalPct', 'freeThrowPct'].includes(k)),
];
const VIEWS = [['leaders', 'Leaders'], ['joueurs', 'Joueurs'], ['equipes', 'Équipes']];

export default async function stats(_, params) {
  const p = Object.fromEntries(params);
  const view = VIEWS.some(([k]) => k === p.vue) ? p.vue : 'leaders';
  const type = p.phase === 'playoffs' ? 3 : '';
  const base = { saison: p.saison, phase: p.phase };
  const q = new URLSearchParams();
  if (p.saison) q.set('season', p.saison);
  if (type) q.set('type', type);
  const cols = view === 'equipes' ? TEAM_COLS : COLS;
  const sort = cols.some(([k]) => k === p.tri) ? p.tri : 'avgPoints';
  const asc = p.sens === 'asc';
  if (view === 'joueurs') { q.set('sort', sort); q.set('dir', asc ? 'asc' : 'desc'); q.set('page', p.page || 1); }

  const route = { leaders: 'leaders', joueurs: 'players', equipes: 'teamstats' }[view];
  const none = view === 'leaders' ? [] : { rows: [] };
  const [meta, data] = await Promise.all([
    api('standings'),
    api(`${route}?${q}`).catch((e) => { if (e.status === 404) return none; throw e; }),
  ]);

  const th = ([k, short, long]) => {
    const on = k === sort;
    return html`<th class="${on ? 'sorted' : ''}" aria-sort="${on ? (asc ? 'ascending' : 'descending') : 'none'}"><a href="${link('stats', { vue: view, ...base, tri: k, sens: on && !asc ? 'asc' : '' })}" title="${long}">${short}${on && (asc ? ' ↑' : ' ↓')}</a></th>`;
  };
  const tds = (s) => cols.map(([k, , , f = n1]) => html`<td class="${k === sort ? 'strong' : ''}">${f(s[k])}</td>`);
  let content;

  if (view === 'leaders') {
    const full = data.filter((c) => c.rows.length);
    content = full.length ? html`<div class="leaders">${full.map(({ stat, rows }) => html`<section class="panel"><h2>${LABELS[stat]}<a href="${link('stats', { vue: 'joueurs', ...base, tri: stat })}">Tout voir</a></h2>
      <ol class="lead">${rows.map((r, i) => html`<li class="${i === 0 ? 'first' : ''}">${face(r.player, i ? 36 : 64)}<span>${playerLink(r.player)}<small>${r.team.abbr}</small></span><b>${n1(r.value)}${/Pct/.test(stat) && ' %'}</b></li>`)}</ol></section>`)}</div>`
      : empty('Aucune statistique pour cette période.');
  } else if (!data.rows.length) {
    content = empty('Aucune statistique pour cette période.');
  } else if (view === 'joueurs') {
    const from = (data.page - 1) * 25;
    const pg = (n) => link('stats', { ...p, page: n });
    content = html`<section class="panel flush"><div class="scroll" tabindex="0" id="players"><table><thead><tr><th class="stick">Joueur</th>${cols.map(th)}</tr></thead>
      <tbody>${data.rows.map((r, i) => html`<tr><th class="stick" scope="row"><span class="tm"><i class="rk">${from + i + 1}</i>${face(r.player, 30)}<span>${playerLink(r.player, r.player.short)}<small>${r.team.abbr}</small></span></span></th>${tds(r.stats)}</tr>`)}</tbody></table></div></section>
      <div class="pager">${data.page > 1 ? html`<a class="btn" href="${pg(data.page - 1)}">Précédent</a>` : html`<span></span>`}<span>Page ${data.page} sur ${data.pages}</span>${data.page < data.pages ? html`<a class="btn" href="${pg(data.page + 1)}">Suivant</a>` : html`<span></span>`}</div>
      <p class="hint">Moyennes par match. Seuls les joueurs ayant assez joué pour être classés apparaissent.</p>`;
  } else {
    const rows = [...data.rows].sort((a, b) => (asc ? 1 : -1) * ((a.stats[sort] ?? 0) - (b.stats[sort] ?? 0)));
    content = html`<section class="panel flush"><div class="scroll" tabindex="0" id="teams"><table><thead><tr><th class="stick">Équipe</th>${cols.map(th)}</tr></thead>
      <tbody>${rows.map((r, i) => html`<tr><th class="stick" scope="row"><span class="tm"><i class="rk">${i + 1}</i>${logo(r.team.abbr, 24)}${teamLink(r.team)}</span></th>${tds(r.stats)}</tr>`)}</tbody></table></div></section><p class="hint">Moyennes par match.</p>`;
  }

  return {
    title: 'Statistiques',
    body: html`<div class="head"><h1>Statistiques</h1><div class="controls">
      ${seg('Vue', VIEWS.map(([k, l]) => [link('stats', { vue: k, ...base }), l, k === view]))}
      ${seasonSelect(meta.seasons, p.saison || meta.season)}
      <label class="field"><span>Phase</span><select data-param="phase"><option value="">Saison régulière</option><option value="playoffs" ${type ? html`selected` : ''}>Playoffs</option></select></label></div></div>${content}`,
    mount(root) {
      // Sur petit écran, amener la colonne triée dans la partie visible du tableau.
      const box = root.querySelector('.scroll'), col = box?.querySelector('.sorted');
      if (col && col.offsetLeft + col.offsetWidth > box.clientWidth) box.scrollLeft = col.offsetLeft + col.offsetWidth - box.clientWidth + 8;
    },
  };
}
