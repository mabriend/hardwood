import { html, api, spoiler, logo, face, seg, dash, ord, dayNum, injStatus, height, weight, teamLink, empty } from '../lib.js';
import { gameBars } from '../charts.js';

const SUM = { avgPoints: 'Points', avgRebounds: 'Rebounds', avgAssists: 'Assists', fieldGoalPct: 'Field goal %' };
const CAREER = [['gamesPlayed', 'GP'], ['avgMinutes', 'MIN'], ['avgPoints', 'PTS'], ['avgRebounds', 'REB'], ['avgAssists', 'AST'], ['avgSteals', 'STL'], ['avgBlocks', 'BLK'], ['avgTurnovers', 'TO'],
  ['fieldGoalPct', 'FG%'], ['threePointFieldGoalPct', '3P%'], ['freeThrowPct', 'FT%']];
const LOG = [['minutes', 'MIN'], ['points', 'PTS'], ['totalRebounds', 'REB'], ['assists', 'AST'], ['steals', 'STL'], ['blocks', 'BLK'], ['turnovers', 'TO'],
  ['fieldGoalsMade-fieldGoalsAttempted', 'FG'], ['threePointFieldGoalsMade-threePointFieldGoalsAttempted', '3PT'], ['freeThrowsMade-freeThrowsAttempted', 'FT']];
const CHART = [['points', 'Points'], ['totalRebounds', 'Rebounds'], ['assists', 'Assists']];
const POS = { G: 'Guard', F: 'Forward', C: 'Center', PG: 'Point guard', SG: 'Shooting guard', SF: 'Small forward', PF: 'Power forward' };

const inches = (s) => { const m = s?.match(/(\d+)'\s*(\d+)/); return m && m[1] * 12 + +m[2]; };
const draft = (s) => { const m = s?.match(/(\d{4}): Rd (\d+), Pk (\d+)(?: \((\w+)\))?/); return m ? `${m[1]}, round ${m[2]}, pick ${m[3]}${m[4] ? ` (${m[4]})` : ''}` : s; };

export default async function player([id], params) {
  const p = await api(`player/${id}`);
  const stat = CHART.find(([k]) => k === params.get('stat')) || CHART[0];
  const games = p.log.games.filter((g) => g.type !== 1); // preseason excluded
  const hid = (g) => spoiler.hidden(g.id, 'post');
  const at = p.log.names.indexOf(stat[0]);
  const chart = at < 0 ? [] : games.slice(0, 15).map((g) => ({ ...g, hide: hid(g), value: Number(g.stats[at]) || 0 })).reverse();
  const pick = (names, defs) => defs.map(([k, l]) => [names.indexOf(k), l]).filter(([i]) => i >= 0);
  const cc = pick(p.career.names, CAREER), lc = pick(p.log.names, LOG);
  const fact = (k, v) => v && html`<div><dt>${k}</dt><dd>${v}</dd></div>`;

  return {
    title: p.name,
    nav: 'stats',
    body: html`
      <section class="hero" style="--team:#${p.team?.color || '888'}">${face(p, 104)}<div><h1>${p.first} <b>${p.last}</b></h1>
        <p>${p.team && html`${logo(p.team.abbr, 22)} ${teamLink({ ...p.team, short: p.team.name })} · `}${[POS[p.pos] || p.pos, p.jersey && `#${p.jersey}`].filter(Boolean).join(' · ')}</p>
        ${p.injury && p.injury.status !== 'Active' && html`<p><em class="badge ${p.injury.status === 'Out' ? 'out' : 'dtd'}">${injStatus(p.injury.status)}</em> <small>${p.injury.comment}</small></p>`}</div></section>
      ${p.summary.length > 0 && html`<div class="tiles">${p.summary.map((s) => html`<div class="tile"><small>${SUM[s.name] || s.name}</small><b>${dash(s.value)}</b>${s.rank && html`<small>${ord(s.rank)} in the league</small>`}</div>`)}</div>`}
      <div class="grid2">
        ${chart.length > 1 && html`<section class="panel wide"><div class="ch-head"><h2>Last ${chart.length} games</h2>${seg('Stat', CHART.map(([k, l]) => [`#/player/${id}?stat=${k}`, l, k === stat[0]]))}</div><div class="chart" id="bars"></div><p class="hint">Dashed line: average over these games.</p></section>`}
        <section class="panel wide"><h2>Profile</h2><dl class="facts">${fact('Age', p.age)}${fact('Height', height(inches(p.height)))}${fact('Weight', weight(parseInt(p.weight, 10)))}${fact('Birthplace', p.birthPlace)}${fact('Draft', draft(p.draft))}${fact('NBA debut', p.debut)}</dl></section>
      </div>
      ${games.length > 0 ? html`<section class="panel flush"><h2>Game log</h2><div class="scroll tall" tabindex="0" id="log"><table><thead><tr><th class="stick">Game</th><th>Result</th>${lc.map(([, l]) => html`<th>${l}</th>`)}</tr></thead>
        <tbody>${games.map((g) => html`<tr><th class="stick" scope="row"><a href="#/game/${g.id}">${g.home ? 'vs' : '@'} ${g.opp.abbr}</a> <small>${dayNum(g.date)}</small></th><td>${hid(g) ? 'Hidden' : html`<i class="wl ${g.result === 'W' ? 'w' : 'l'}">${g.result === 'W' ? 'W' : 'L'}</i>${g.us}–${g.them}`}</td>${lc.map(([i, l]) => html`<td class="${l === 'PTS' ? 'strong' : ''}">${g.stats[i]}</td>`)}</tr>`)}</tbody></table></div></section>` : empty('No games played this season.')}
      ${p.career.seasons.length > 0 && html`<section class="panel flush"><h2>Career <small>regular season, per-game averages</small></h2><div class="scroll" tabindex="0" id="career"><table><thead><tr><th class="stick">Season</th>${cc.map(([, l]) => html`<th>${l}</th>`)}</tr></thead>
        <tbody>${[...p.career.seasons].reverse().map((s) => html`<tr><th class="stick" scope="row">${s.season} <small>${s.team.abbr}</small></th>${cc.map(([i, l]) => html`<td class="${l === 'PTS' ? 'strong' : ''}">${dash(s.stats[i])}</td>`)}</tr>`)}
        ${p.career.career.length > 0 && html`<tr class="total"><th class="stick" scope="row">Career</th>${cc.map(([i]) => html`<td>${dash(p.career.career[i])}</td>`)}</tr>`}</tbody></table></div></section>`}`,
    mount(root) {
      const el = root.querySelector('#bars');
      return el ? gameBars(el, chart, stat[1]) : undefined;
    },
  };
}
