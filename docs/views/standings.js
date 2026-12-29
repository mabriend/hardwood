import { html, api, logo, favs, teamLink, seg, seasonSelect, sectionTabs, link, n1, signed, winPct, dash, confName, empty } from '../lib.js';

const VIEWS = [['conference', 'Conference'], ['division', 'Division'], ['league', 'League']];

function table(title, rows, zones, mine) {
  const lead = rows[0];
  return html`<section class="panel flush"><h2>${title}</h2><div class="scroll" tabindex="0" id="t-${title.replace(/\W/g, '')}"><table class="standings">
    <thead><tr><th class="stick">Team</th><th>W</th><th>L</th><th>PCT</th><th><abbr title="Games behind">GB</abbr></th><th><abbr title="Last 10 games">L10</abbr></th><th>Streak</th><th>Home</th><th>Away</th><th>Conf.</th><th><abbr title="Points per game">PPG</abbr></th><th><abbr title="Opponent points per game">OPP</abbr></th><th>Diff.</th></tr></thead>
    <tbody>${rows.map((r, i) => {
      const gb = (lead.w - r.w + r.l - lead.l) / 2;
      return html`<tr class="${zones && zones.includes(i + 1) ? 'cut' : ''} ${mine.has(r.team.id) ? 'mine' : ''}">
        <th class="stick" scope="row"><span class="tm"><i class="rk">${i + 1}</i>${logo(r.team.abbr, 24)}${teamLink(r.team)}</span></th>
        <td class="strong">${r.w}</td><td class="strong">${r.l}</td><td>${winPct(r.pct)}</td><td>${gb > 0 ? n1(gb) : '–'}</td><td>${r.l10 || '–'}</td>
        <td class="${/^W/.test(r.streak) ? 'up' : 'down'}">${dash(r.streak)}</td><td>${r.home || '–'}</td><td>${r.road || '–'}</td><td>${r.vsConf || '–'}</td>
        <td>${n1(r.pf)}</td><td>${n1(r.pa)}</td><td class="${r.diff > 0 ? 'up' : 'down'}">${signed(r.diff)}</td></tr>`;
    })}</tbody></table></div></section>`;
}

export default async function standings(_, params) {
  const season = params.get('season');
  const view = VIEWS.some(([k]) => k === params.get('view')) ? params.get('view') : 'conference';
  const data = await api(`standings${season ? `?season=${season}` : ''}`);
  const year = Number(season) || data.season;
  const byPct = (a, b) => b.pct - a.pct || b.w - a.w || b.diff - a.diff;
  const bySeed = (a, b) => (a.seed && b.seed ? a.seed - b.seed : byPct(a, b));
  const group = (key) => [...new Set(data.rows.map((r) => r[key]))].map((k) => [k, data.rows.filter((r) => r[key] === k)]);
  // Play-in (7th to 10th) since 2020-21; before that the top eight qualified.
  const playIn = year >= 2021;
  const mine = favs.all();
  const groups = view === 'league' ? [['League', data.rows, byPct]]
    : view === 'division' ? group('div').map(([k, r]) => [`${k} Division`, r, byPct])
      : group('conf').map(([k, r]) => [confName(k), r, bySeed]);

  return {
    title: 'Standings',
    body: html`<div class="head"><h1>Standings</h1><div class="controls">
        ${sectionTabs('standings', season)}${seasonSelect(data.seasons, year)}
        ${seg('Group by', VIEWS.map(([k, l]) => [link('standings', { view: k, season }), l, k === view]))}</div></div>
      ${data.rows.length ? html`<div class="${view === 'league' ? '' : 'tables'}">${groups.map(([t, r, sort]) =>
        table(t, [...r].sort(sort), view === 'conference' && (playIn ? [6, 10] : [8]), mine))}</div>` : empty('Standings are not available for this season.')}
      ${view === 'conference' && html`<p class="hint">${playIn ? 'Seeds 1–6 qualify for the playoffs, 7–10 for the play-in tournament.' : 'The top eight qualify for the playoffs.'}</p>`}`,
  };
}
