import { html, api, logo, favs, teamLink, seg, seasonSelect, link, n1, signed, streak, division, confName, empty } from '../lib.js';

const VIEWS = [['conference', 'Conférences'], ['division', 'Divisions'], ['ligue', 'Ligue']];

function table(title, rows, zones, mine) {
  const lead = rows[0];
  return html`<section class="panel flush"><h2>${title}</h2><div class="scroll" tabindex="0" id="t-${title.replace(/\W/g, '')}"><table class="standings">
    <thead><tr><th class="stick">Équipe</th><th>V</th><th>D</th><th>%</th><th><abbr title="Matchs de retard">Ret.</abbr></th><th><abbr title="10 derniers matchs">10 der.</abbr></th><th>Série</th><th>Dom.</th><th>Ext.</th><th>Conf.</th><th><abbr title="Points marqués par match">PM</abbr></th><th><abbr title="Points encaissés par match">PE</abbr></th><th>Diff.</th></tr></thead>
    <tbody>${rows.map((r, i) => {
      const gb = (lead.w - r.w + r.l - lead.l) / 2;
      return html`<tr class="${zones && zones.includes(i + 1) ? 'cut' : ''} ${mine.has(r.team.id) ? 'mine' : ''}">
        <th class="stick" scope="row"><span class="tm"><i class="rk">${i + 1}</i>${logo(r.team.abbr, 24)}${teamLink(r.team)}</span></th>
        <td class="strong">${r.w}</td><td class="strong">${r.l}</td><td>${n1(r.pct * 100)}</td><td>${gb > 0 ? n1(gb) : '–'}</td><td>${r.l10 || '–'}</td>
        <td class="${/^W/.test(r.streak) ? 'up' : 'down'}">${streak(r.streak)}</td><td>${r.home || '–'}</td><td>${r.road || '–'}</td><td>${r.vsConf || '–'}</td>
        <td>${n1(r.pf)}</td><td>${n1(r.pa)}</td><td class="${r.diff > 0 ? 'up' : 'down'}">${signed(r.diff)}</td></tr>`;
    })}</tbody></table></div></section>`;
}

export default async function standings(_, params) {
  const season = params.get('saison');
  const view = VIEWS.some(([k]) => k === params.get('vue')) ? params.get('vue') : 'conference';
  const data = await api(`standings${season ? `?season=${season}` : ''}`);
  const year = Number(season) || data.season;
  const byPct = (a, b) => b.pct - a.pct || b.w - a.w || b.diff - a.diff;
  const bySeed = (a, b) => (a.seed && b.seed ? a.seed - b.seed : byPct(a, b));
  const group = (key) => [...new Set(data.rows.map((r) => r[key]))].map((k) => [k, data.rows.filter((r) => r[key] === k)]);
  // Play-in (7e à 10e) depuis 2020-21 ; auparavant les huit premiers étaient qualifiés.
  const playIn = year >= 2021;
  const mine = favs.all();
  const groups = view === 'ligue' ? [['Ligue', data.rows, byPct]]
    : view === 'division' ? group('div').map(([k, r]) => [`Division ${division(k)}`, r, byPct])
      : group('conf').map(([k, r]) => [confName(k), r, bySeed]);

  return {
    title: 'Classement',
    body: html`<div class="head"><h1>Classement</h1><div class="controls">
        ${seg('Regrouper par', VIEWS.map(([k, l]) => [link('classement', { vue: k, saison: season }), l, k === view]))}
        ${seasonSelect(data.seasons, year)}</div></div>
      ${data.rows.length ? html`<div class="${view === 'ligue' ? '' : 'tables'}">${groups.map(([t, r, sort]) =>
        table(t, [...r].sort(sort), view === 'conference' && (playIn ? [6, 10] : [8]), mine))}</div>` : empty('Classement indisponible pour cette saison.')}
      ${view === 'conference' && html`<p class="hint">${playIn ? 'Les places 1 à 6 qualifient pour les playoffs, 7 à 10 pour le play-in.' : 'Les huit premiers sont qualifiés pour les playoffs.'}</p>`}`,
  };
}
