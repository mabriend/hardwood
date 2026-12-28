import { html, api, logo, face, seg, comma, ord, dayNum, injStatus, teamLink, empty } from '../lib.js';
import { gameBars } from '../charts.js';

const SUM = { avgPoints: 'Points', avgRebounds: 'Rebonds', avgAssists: 'Passes', fieldGoalPct: 'Tirs %' };
const CAREER = [['gamesPlayed', 'MJ'], ['avgMinutes', 'MIN'], ['avgPoints', 'PTS'], ['avgRebounds', 'REB'], ['avgAssists', 'PD'], ['avgSteals', 'INT'], ['avgBlocks', 'CTR'], ['avgTurnovers', 'BP'],
  ['fieldGoalPct', 'TIRS %'], ['threePointFieldGoalPct', '3PTS %'], ['freeThrowPct', 'LF %']];
const LOG = [['minutes', 'MIN'], ['points', 'PTS'], ['totalRebounds', 'REB'], ['assists', 'PD'], ['steals', 'INT'], ['blocks', 'CTR'], ['turnovers', 'BP'],
  ['fieldGoalsMade-fieldGoalsAttempted', 'TIRS'], ['threePointFieldGoalsMade-threePointFieldGoalsAttempted', '3PTS'], ['freeThrowsMade-freeThrowsAttempted', 'LF']];
const CHART = [['points', 'Points'], ['totalRebounds', 'Rebonds'], ['assists', 'Passes']];
const POS = { G: 'Arrière', F: 'Ailier', C: 'Pivot', PG: 'Meneur', SG: 'Arrière', SF: 'Ailier', PF: 'Ailier fort' };

const metres = (s) => { const m = s?.match(/(\d+)'\s*(\d+)/); return m && `${((m[1] * 12 + +m[2]) * 0.0254).toFixed(2).replace('.', ',')} m`; };
const kilos = (s) => (parseInt(s, 10) ? `${Math.round(parseInt(s, 10) * 0.4536)} kg` : null);
const draft = (s) => { const m = s?.match(/(\d{4}): Rd (\d+), Pk (\d+)(?: \((\w+)\))?/); return m ? `${m[1]}, ${ord(+m[2])} tour, ${ord(+m[3])} choix${m[4] ? ` (${m[4]})` : ''}` : s === 'Undrafted' ? 'Non drafté' : s; };

export default async function player([id], params) {
  const p = await api(`player/${id}`);
  const stat = CHART.find(([k]) => k === params.get('stat')) || CHART[0];
  const games = p.log.games.filter((g) => g.type !== 1); // sans la présaison
  const at = p.log.names.indexOf(stat[0]);
  const chart = at < 0 ? [] : games.slice(0, 15).map((g) => ({ ...g, value: Number(g.stats[at]) || 0 })).reverse();
  const pick = (names, defs) => defs.map(([k, l]) => [names.indexOf(k), l]).filter(([i]) => i >= 0);
  const cc = pick(p.career.names, CAREER), lc = pick(p.log.names, LOG);
  const fact = (k, v) => v && html`<div><dt>${k}</dt><dd>${v}</dd></div>`;

  return {
    title: p.name,
    nav: 'stats',
    body: html`
      <section class="hero" style="--team:#${p.team?.color || '888'}">${face(p, 104)}<div><h1>${p.first} <b>${p.last}</b></h1>
        <p>${p.team && html`${logo(p.team.abbr, 22)} ${teamLink({ ...p.team, short: p.team.name })} · `}${[POS[p.pos] || p.pos, p.jersey && `n° ${p.jersey}`].filter(Boolean).join(' · ')}</p>
        ${p.injury && p.injury.status !== 'Active' && html`<p><em class="badge ${p.injury.status === 'Out' ? 'out' : 'dtd'}">${injStatus(p.injury.status)}</em> <small lang="en">${p.injury.comment}</small></p>`}</div></section>
      ${p.summary.length > 0 && html`<div class="tiles">${p.summary.map((s) => html`<div class="tile"><small>${SUM[s.name] || s.name}</small><b>${comma(s.value)}</b>${s.rank && html`<small>${ord(s.rank)} de la ligue</small>`}</div>`)}</div>`}
      <div class="grid2">
        ${chart.length > 1 && html`<section class="panel wide"><div class="ch-head"><h2>${chart.length} derniers matchs</h2>${seg('Statistique', CHART.map(([k, l]) => [`#/joueur/${id}?stat=${k}`, l, k === stat[0]]))}</div><div class="chart" id="bars"></div><p class="hint">Trait pointillé : moyenne sur ces matchs.</p></section>`}
        <section class="panel wide"><h2>Profil</h2><dl class="facts">${fact('Âge', p.age && `${p.age} ans`)}${fact('Taille', metres(p.height))}${fact('Poids', kilos(p.weight))}${fact('Lieu de naissance', p.birthPlace)}${fact('Draft', draft(p.draft))}${fact('Débuts en NBA', p.debut)}</dl></section>
      </div>
      ${games.length > 0 ? html`<section class="panel flush"><h2>Matchs de la saison</h2><div class="scroll tall" tabindex="0" id="log"><table><thead><tr><th class="stick">Match</th><th>Résultat</th>${lc.map(([, l]) => html`<th>${l}</th>`)}</tr></thead>
        <tbody>${games.map((g) => html`<tr><th class="stick" scope="row"><a href="#/match/${g.id}">${g.home ? 'vs' : 'à'} ${g.opp.abbr}</a> <small>${dayNum(g.date)}</small></th><td><i class="wl ${g.result === 'W' ? 'w' : 'l'}">${g.result === 'W' ? 'V' : 'D'}</i>${g.us}–${g.them}</td>${lc.map(([i, l]) => html`<td class="${l === 'PTS' ? 'strong' : ''}">${g.stats[i]}</td>`)}</tr>`)}</tbody></table></div></section>` : empty('Aucun match joué cette saison.')}
      ${p.career.seasons.length > 0 && html`<section class="panel flush"><h2>Carrière <small>saison régulière, moyennes par match</small></h2><div class="scroll" tabindex="0" id="career"><table><thead><tr><th class="stick">Saison</th>${cc.map(([, l]) => html`<th>${l}</th>`)}</tr></thead>
        <tbody>${[...p.career.seasons].reverse().map((s) => html`<tr><th class="stick" scope="row">${s.season} <small>${s.team.abbr}</small></th>${cc.map(([i, l]) => html`<td class="${l === 'PTS' ? 'strong' : ''}">${comma(s.stats[i])}</td>`)}</tr>`)}
        ${p.career.career.length > 0 && html`<tr class="total"><th class="stick" scope="row">Carrière</th>${cc.map(([i]) => html`<td>${comma(p.career.career[i])}</td>`)}</tr>`}</tbody></table></div></section>`}`,
    mount(root) {
      const el = root.querySelector('#bars');
      return el ? gameBars(el, chart, stat[1]) : undefined;
    },
  };
}
