import { html, api, spoiler, revealBtn, videoPanel, playVideo, logo, face, statusText, quarter, dateTime, dash, n0, playerLink, injStatus, injPart, seg, empty, dayNum } from '../lib.js';
import { gameKey } from '../data/highlights.js';
import { winProbChart } from '../charts.js';

const COMPARE = [
  ['fieldGoalPct', 'Field goal %'], ['threePointFieldGoalPct', '3-point %'], ['freeThrowPct', 'Free throw %'],
  ['totalRebounds', 'Rebounds'], ['offensiveRebounds', 'Offensive rebounds'], ['assists', 'Assists'], ['steals', 'Steals'],
  ['blocks', 'Blocks'], ['totalTurnovers', 'Turnovers'], ['pointsInPaint', 'Points in the paint'], ['fastBreakPoints', 'Fast break points'],
  ['largestLead', 'Largest lead'],
];
const COMPARE_PRE = [
  ['avgPoints', 'Points per game'], ['avgPointsAgainst', 'Points allowed'], ['fieldGoalPct', 'Field goal %'], ['threePointFieldGoalPct', '3-point %'],
  ['avgRebounds', 'Rebounds'], ['avgAssists', 'Assists'], ['avgSteals', 'Steals'], ['avgBlocks', 'Blocks'],
];
const LEAD = { points: 'Points', rebounds: 'Rebounds', assists: 'Assists' };
const BOX = ['MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'TO', 'FG', '3PT', 'FT', 'PF', '+/-'];

function compare(g, defs) {
  const rows = defs.filter(([k]) => g.away.stats[k] !== undefined && g.home.stats[k] !== undefined);
  if (!rows.length) return '';
  return html`<section class="panel"><h2>${g.status.state === 'pre' ? 'Season averages' : 'Team stats'}</h2>
    <div class="cmp-head"><span><i class="key away"></i>${g.away.short}</span><span>${g.home.short}<i class="key home"></i></span></div>
    ${rows.map(([k, label]) => {
      const a = parseFloat(g.away.stats[k]) || 0, h = parseFloat(g.home.stats[k]) || 0;
      return html`<div class="cmp"><b>${dash(g.away.stats[k])}</b><span>${label}</span><b>${dash(g.home.stats[k])}</b>
        <div class="cmp-bar"><i class="away" style="flex:${a + h ? a : 1}"></i><i class="home" style="flex:${a + h ? h : 1}"></i></div></div>`;
    })}</section>`;
}

function leaders(g) {
  const stats = ['points', 'rebounds', 'assists'].filter((s) => g.away.leaders.some((l) => l.stat === s) && g.home.leaders.some((l) => l.stat === s));
  if (!stats.length) return '';
  const cell = (t, s) => {
    const l = t.leaders.find((x) => x.stat === s);
    return html`<div class="duel-p">${face(l.player, 44)}<span>${playerLink(l.player, l.player.short)}</span><b>${dash(l.value)}</b></div>`;
  };
  return html`<section class="panel"><h2>Top performers</h2>${stats.map((s) =>
    html`<div class="duel">${cell(g.away, s)}<small>${LEAD[s]}</small>${cell(g.home, s)}</div>`)}</section>`;
}

const injuries = (g) => {
  if (!g.home.injuries.length && !g.away.injuries.length) return '';
  return html`<section class="panel"><h2>Injury report</h2><div class="cols">${[g.away, g.home].map((t) => html`<div><h3>${t.short}</h3>
    ${t.injuries.length ? html`<ul class="plain">${t.injuries.map((i) => html`<li>${playerLink(i.player)} <small>${injStatus(i.status)}${i.part && ` · ${injPart(i.part)}`}</small></li>`)}</ul>` : html`<p class="muted">No injuries reported</p>`}</div>`)}</div></section>`;
};

const series = (g) => {
  if (g.series.length < 2) return '';
  return html`<section class="panel"><h2>Season series</h2><ul class="plain">${g.series.map((e) => {
    const a = e.teams.find((t) => t.homeAway === 'away'), h = e.teams.find((t) => t.homeAway === 'home');
    if (!a || !h) return '';
    return html`<li><a class="series" href="#/game/${e.id}"><small>${dayNum(e.date)}</small><span>${a.abbr} ${e.state === 'post' && !spoiler.hidden(e.id, e.state) ? html`<b>${a.score} – ${h.score}</b>` : '@'} ${h.abbr}</span></a></li>`;
  })}</ul></section>`;
};

function box(t) {
  if (!t.box) return '';
  const cols = BOX.map((k) => t.box.names.indexOf(k)).filter((i) => i >= 0);
  const played = t.box.players.filter((p) => !p.dnp), dnp = t.box.players.filter((p) => p.dnp);
  return html`<section class="panel flush"><h2>${logo(t.abbr, 24)} ${t.name}</h2><div class="scroll" tabindex="0" id="box-${t.id}"><table>
    <thead><tr><th class="stick">Player</th>${cols.map((i) => html`<th>${t.box.names[i]}</th>`)}</tr></thead>
    <tbody>${played.map((p, k) => html`<tr class="${p.starter && !played[k + 1]?.starter ? 'cut' : ''}"><th class="stick" scope="row">${playerLink(p.player, p.player.short)} <small>${p.starter ? p.player.pos : ''}</small></th>${cols.map((i) =>
      html`<td class="${t.box.names[i] === 'PTS' ? 'strong' : ''}">${p.stats[i]}</td>`)}</tr>`)}
    <tr class="total"><th class="stick" scope="row">Total</th>${cols.map((i) => html`<td>${t.box.totals?.[i]}</td>`)}</tr></tbody></table></div>
    ${dnp.length > 0 && html`<p class="hint pad">Did not play: ${dnp.map((p) => p.player.short).join(', ')}</p>`}</section>`;
}

function plays(g, q, all) {
  const qs = [...new Set(g.plays.map((p) => p.q))];
  const cur = qs.includes(q) ? q : qs.at(-1);
  const list = g.plays.filter((p) => p.q === cur && (all || p.scoring)).reverse();
  return html`<section class="panel"><div class="controls">
    ${seg('Period', qs.map((x) => [`#/game/${g.id}?view=plays&q=${x}${all ? '&all=1' : ''}`, quarter(x), x === cur]))}
    ${seg('Filter', [[`#/game/${g.id}?view=plays&q=${cur}`, 'Scoring', !all], [`#/game/${g.id}?view=plays&q=${cur}&all=1`, 'All plays', all]])}</div>
    <ol class="plays">${list.map((p) => html`<li class="${p.scoring ? 'pt' : ''}"><time>${p.clock}</time>${p.team ? logo(p.team === g.home.id ? g.home.abbr : g.away.abbr, 22) : html`<span></span>`}<span>${p.text}</span><b>${p.scoring && `${p.a}–${p.h}`}</b></li>`)}</ol>
    ${!list.length && empty('No plays for this period.')}</section>`;
}

export default async function game([id], params) {
  const [g, videos] = await Promise.all([api(`game/${id}`), api('highlights')]);
  const video = g.status.state === 'post' && videos[gameKey(g)];
  const pre = g.status.state === 'pre';
  const hide = spoiler.hidden(g.id, g.status.state);
  const tabs = [['summary', 'Summary']];
  if (!hide && g.home.box?.players.some((p) => !p.dnp)) tabs.push(['box', 'Box score']);
  if (!hide && g.plays.length) tabs.push(['plays', 'Play-by-play']);
  const view = tabs.some(([k]) => k === params.get('view')) ? params.get('view') : 'summary';
  const nq = Math.max(4, g.home.periods.length);
  const side = (t) => html`<a class="mt-team" href="#/team/${t.id}">${logo(t.abbr, 72)}<b>${t.short}</b><small>${!hide && t.record}</small></a>`;
  const hasProb = !hide && g.winProb.length > 10;

  return {
    title: `${g.away.abbr} – ${g.home.abbr}`,
    nav: 'scores',
    body: html`
      <section class="match" style="--a:#${g.away.color || '888'};--h:#${g.home.color || '888'}">
        <h1 class="sr">${g.away.name} – ${g.home.name}</h1>
        ${side(g.away)}
        <div class="mt-mid"><span class="mt-status">${g.status.state === 'in' && html`<i class="live"></i>`}${pre ? (g.status.timeValid ? dateTime(g.date) : statusText(g.status, g.date)) : statusText(g.status, g.date, hide)}</span>
          ${pre ? html`<span class="mt-score vs">@</span>` : hide ? revealBtn(g.id, 'Reveal score') : html`<span class="mt-score"><span class="${g.home.winner ? 'lost' : ''}">${g.away.score}</span><i>–</i><span class="${g.away.winner ? 'lost' : ''}">${g.home.score}</span></span>`}
          <small>${[g.note, !pre && dateTime(g.date)].filter(Boolean).join(' · ')}</small></div>
        ${side(g.home)}
      </section>
      ${video && view === 'summary' && videoPanel(g, video)}
      ${tabs.length > 1 && seg('Game sections', tabs.map(([k, l]) => [`#/game/${g.id}?view=${k}`, l, k === view]))}
      ${view === 'box' && html`${box(g.away)}${box(g.home)}<p class="hint">STL: steals · BLK: blocks · TO: turnovers · FG: field goals · FT: free throws · PF: personal fouls</p>`}
      ${view === 'plays' && plays(g, Number(params.get('q')), params.has('all'))}
      ${view === 'summary' && html`<div class="grid2">
        ${!pre && !hide && g.home.periods.length > 0 && html`<section class="panel flush wide"><h2>Score by quarter</h2><div class="scroll" tabindex="0" id="periods"><table class="periods"><thead><tr><th class="stick">Team</th>${Array.from({ length: nq }, (_, i) => html`<th>${quarter(i + 1)}</th>`)}<th>Total</th></tr></thead>
          <tbody>${[g.away, g.home].map((t) => html`<tr><th class="stick" scope="row">${logo(t.abbr, 22)} ${t.short}</th>${Array.from({ length: nq }, (_, i) => html`<td>${t.periods[i] ?? '–'}</td>`)}<td class="strong">${t.score}</td></tr>`)}</tbody></table></div></section>`}
        ${hasProb && html`<section class="panel wide"><h2>Win probability</h2><div class="chart" id="prob"></div></section>`}
        <div class="col side">${!hide && leaders(g)}${g.status.state !== 'post' && injuries(g)}${series(g)}
        <section class="panel"><h2>Game info</h2><dl class="facts">
          <div><dt>Venue</dt><dd>${[g.venue, g.venue?.includes(g.city) ? null : g.city].filter(Boolean).join(', ') || '–'}</dd></div>
          ${g.attendance && html`<div><dt>Attendance</dt><dd>${n0(g.attendance)}</dd></div>`}
          ${g.officials.length > 0 && html`<div><dt>Officials</dt><dd>${g.officials.join(', ')}</dd></div>`}</dl></section></div>
        <div class="col">${!hide && compare(g, pre ? COMPARE_PRE : COMPARE)}</div></div>`}`,
    refresh: g.status.state === 'in' ? 15 : pre ? 60 : 0,
    mount(root) {
      const play = () => playVideo(root, `${g.away.name} – ${g.home.name} highlights`);
      root.querySelector('[data-video]')?.addEventListener('click', play);
      if (params.has('watch')) {
        play();
        history.replaceState(null, '', `#/game/${g.id}`); // so that going back or refreshing does not restart it
      }
      const el = root.querySelector('#prob');
      return el ? winProbChart(el, g) : undefined;
    },
  };
}
