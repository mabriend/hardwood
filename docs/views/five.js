import { html, api, logo, face, playerLink, n1, spoiler, revealBtn, dayLong, ymdToDate, usToday, empty } from '../lib.js';
import { dayNav, dayControls, onPick } from './scores.js';

const PARTS = [['production', 'Production'], ['impact', 'Impact'], ['clutch', 'Clutch'], ['opposition', 'Opposition']];
const POSITION = { G: 'Guard', F: 'Forward', C: 'Center' };
const signed = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + n1(Math.abs(v));
const line = (l) => Object.entries(l.stats).filter(([k, v]) => v && (k === 'PTS' || k === 'REB' || k === 'AST' || v >= 3)).map(([k, v]) => `${v} ${k.toLowerCase()}`).join(', ');
const result = (l) => html`<a href="#/game/${l.gameId}">${l.won ? 'Won' : 'Lost'} ${l.score.join('–')} vs ${l.opp.abbr}</a>${l.opp.record && ` (${l.opp.record.replace('-', '–')})`}`;
const tags = (l) => [
  l.doubles >= 3 && 'Triple-double', l.parts.clutch >= 3 && 'Clutch', l.opp.strong && 'Top opponent',
].filter(Boolean);

/** Half court seen from above, basket at the bottom: guards, then forwards, then the center. */
function court(five) {
  const seen = {};
  const spot = (l) => { seen[l.slot] = (seen[l.slot] || 0) + 1; return l.slot + seen[l.slot]; };
  return html`<div class="court"><svg viewBox="0 0 500 470" preserveAspectRatio="none" aria-hidden="true"><path d="M170 470V280h160v190M190 280a60 60 0 0 1 120 0M30 470V330a237 237 0 0 1 440 0v140M190 0a60 60 0 0 0 120 0M220 430h60"/><circle cx="250" cy="418" r="9"/></svg>
    ${five.map((l) => html`<a class="spot ${spot(l)}" href="#/player/${l.player.id}" style="--team:#${l.team.color || '888'}">${face(l.player, 64)}<b>${l.player.short}</b><small>${POSITION[l.slot]}</small></a>`)}</div>`;
}

const card = (l, i) => html`<li class="panel fv ${i === 0 ? 'first' : ''}"><div class="fv-top">
    <div><b>${playerLink(l.player)}</b><small>${logo(l.team.abbr, 20)} ${l.team.short} · ${l.minutes} min</small></div>
    <span class="fv-rate"><b>${n1(l.rating)}</b><small>${i === 0 ? 'Player of the night' : 'Rating'}</small></span></div>
  <p class="fv-line">${line(l)}</p><p class="fv-res">${result(l)}</p>
  ${tags(l).length > 0 && html`<p class="fv-tags">${tags(l).map((t) => html`<span>${t}</span>`)}</p>`}
  <dl class="fv-parts">${PARTS.map(([k, name], n) => html`<div><dt>${name}</dt><dd>${n ? signed(l.parts[k]) : n1(l.parts[k])}</dd></div>`)}</dl></li>`;

export default async function five([date]) {
  if (date && !/^\d{8}$/.test(date)) date = undefined;
  const d = await api(`five${date ? `?date=${date}` : ''}`);
  const day = d.day || usToday();
  const key = `five-${day}`;
  let content;
  if (!d.five.length) {
    content = empty(d.missing ? 'The box scores are not available right now. Try again in a moment.' : 'No finished games on this day.');
  } else if (spoiler.hidden(key, 'post')) {
    content = html`<div class="empty"><p>The five is hidden because it gives away results.</p><p>${revealBtn(key, 'Reveal the five')}</p></div>`;
  } else {
    const waiting = d.live + d.toCome;
    content = html`${waiting > 0 && html`<p class="hint">Provisional: ${waiting} ${waiting > 1 ? 'games are' : 'game is'} not finished yet.</p>`}
      ${d.missing > 0 && html`<p class="hint">${d.missing} of ${d.played} box scores could not be loaded.</p>`}
      <div class="five">${court(d.five)}<ol class="fv-list">${d.five.map(card)}</ol></div>
      ${d.next.length > 0 && html`<section class="panel"><h2>Just missed</h2><ol class="fv-next">${d.next.map((l) => html`<li>${face(l.player, 40)}<span><b>${playerLink(l.player)}</b><small>${POSITION[l.slot]}, ${l.team.abbr} · ${line(l)}</small></span><b>${n1(l.rating)}</b></li>`)}</ol></section>`}
      <section class="panel"><h2>How the rating works</h2><dl class="fv-how">
        <div><dt>Production</dt><dd>Everything in the box score, rewarding efficiency and penalising misses, fouls and turnovers (Game Score formula).</dd></div>
        <div><dt>Impact</dt><dd>Plus-minus while on the court, plus 2 points for a win. From −4 to +6.</dd></div>
        <div><dt>Clutch</dt><dd>How much the player's baskets raised the team's chance of winning in the 4th quarter and overtime. Up to +6. Not available for older seasons.</dd></div>
        <div><dt>Opposition</dt><dd>Bonus against a winning team, penalty against a losing one, based on its record. It grows with production.</dd></div></dl>
        <p class="hint">The five is made of two guards, two forwards and a center, with at least 15 minutes played. This is Hardwood's own rating, not an official one.</p></section>`;
  }
  return {
    title: 'Five of the night',
    nav: 'scores',
    body: html`<div class="head"><h1>Five of the night</h1>${dayControls(day, 'five')}</div>${dayNav(day, 'five')}<p class="fv-day">${dayLong(ymdToDate(day))}</p>${content}`,
    refresh: d.live ? 60 : d.toCome && day === usToday() ? 300 : 0,
    mount: (root) => onPick(root, 'five'),
  };
}
