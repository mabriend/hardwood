import { html, api, logo, face, statusText, quarter, dateTime, comma, n0, playerLink, injStatus, injPart, seg, empty, dayNum } from '../lib.js';
import { winProbChart } from '../charts.js';

const COMPARE = [
  ['fieldGoalPct', 'Tirs %'], ['threePointFieldGoalPct', '3 points %'], ['freeThrowPct', 'Lancers francs %'],
  ['totalRebounds', 'Rebonds'], ['offensiveRebounds', 'Rebonds offensifs'], ['assists', 'Passes décisives'], ['steals', 'Interceptions'],
  ['blocks', 'Contres'], ['totalTurnovers', 'Balles perdues'], ['pointsInPaint', 'Points dans la raquette'], ['fastBreakPoints', 'Points en contre-attaque'],
  ['largestLead', 'Plus gros écart'],
];
const COMPARE_PRE = [
  ['avgPoints', 'Points marqués'], ['avgPointsAgainst', 'Points encaissés'], ['fieldGoalPct', 'Tirs %'], ['threePointFieldGoalPct', '3 points %'],
  ['avgRebounds', 'Rebonds'], ['avgAssists', 'Passes décisives'], ['avgSteals', 'Interceptions'], ['avgBlocks', 'Contres'],
];
const LEAD = { points: 'Points', rebounds: 'Rebonds', assists: 'Passes' };
const BOX = { MIN: 'MIN', PTS: 'PTS', REB: 'REB', AST: 'PD', STL: 'INT', BLK: 'CTR', TO: 'BP', FG: 'TIRS', '3PT': '3PTS', FT: 'LF', PF: 'F', '+/-': '+/-' };

function compare(g, defs) {
  const rows = defs.filter(([k]) => g.away.stats[k] !== undefined && g.home.stats[k] !== undefined);
  if (!rows.length) return '';
  return html`<section class="panel"><h2>${g.status.state === 'pre' ? 'Moyennes de la saison' : 'Statistiques des équipes'}</h2>
    <div class="cmp-head"><span><i class="key away"></i>${g.away.short}</span><span>${g.home.short}<i class="key home"></i></span></div>
    ${rows.map(([k, label]) => {
      const a = parseFloat(g.away.stats[k]) || 0, h = parseFloat(g.home.stats[k]) || 0;
      return html`<div class="cmp"><b>${comma(g.away.stats[k])}</b><span>${label}</span><b>${comma(g.home.stats[k])}</b>
        <div class="cmp-bar"><i class="away" style="flex:${a + h ? a : 1}"></i><i class="home" style="flex:${a + h ? h : 1}"></i></div></div>`;
    })}</section>`;
}

function leaders(g) {
  const stats = ['points', 'rebounds', 'assists'].filter((s) => g.away.leaders.some((l) => l.stat === s) && g.home.leaders.some((l) => l.stat === s));
  if (!stats.length) return '';
  const cell = (t, s) => {
    const l = t.leaders.find((x) => x.stat === s);
    return html`<div class="duel-p">${face(l.player, 44)}<span>${playerLink(l.player, l.player.short)}</span><b>${comma(l.value)}</b></div>`;
  };
  return html`<section class="panel"><h2>Meilleurs joueurs</h2>${stats.map((s) =>
    html`<div class="duel">${cell(g.away, s)}<small>${LEAD[s]}</small>${cell(g.home, s)}</div>`)}</section>`;
}

const injuries = (g) => {
  if (!g.home.injuries.length && !g.away.injuries.length) return '';
  return html`<section class="panel"><h2>Blessures et absences</h2><div class="cols">${[g.away, g.home].map((t) => html`<div><h3>${t.short}</h3>
    ${t.injuries.length ? html`<ul class="plain">${t.injuries.map((i) => html`<li>${playerLink(i.player)} <small>${injStatus(i.status)}${i.part && ` · ${injPart(i.part)}`}</small></li>`)}</ul>` : html`<p class="muted">Aucune absence signalée</p>`}</div>`)}</div></section>`;
};

const series = (g) => {
  if (g.series.length < 2) return '';
  return html`<section class="panel"><h2>Confrontations de la saison</h2><ul class="plain">${g.series.map((e) => {
    const a = e.teams.find((t) => t.homeAway === 'away'), h = e.teams.find((t) => t.homeAway === 'home');
    if (!a || !h) return '';
    return html`<li><a class="series" href="#/match/${e.id}"><small>${dayNum(e.date)}</small><span>${a.abbr} ${e.state === 'post' ? html`<b>${a.score} – ${h.score}</b>` : 'à'} ${h.abbr}</span></a></li>`;
  })}</ul></section>`;
};

function box(t) {
  if (!t.box) return '';
  const cols = Object.keys(BOX).map((k) => t.box.names.indexOf(k)).filter((i) => i >= 0);
  const played = t.box.players.filter((p) => !p.dnp), dnp = t.box.players.filter((p) => p.dnp);
  return html`<section class="panel flush"><h2>${logo(t.abbr, 24)} ${t.name}</h2><div class="scroll" tabindex="0" id="box-${t.id}"><table>
    <thead><tr><th class="stick">Joueur</th>${cols.map((i) => html`<th>${BOX[t.box.names[i]]}</th>`)}</tr></thead>
    <tbody>${played.map((p, k) => html`<tr class="${p.starter && !played[k + 1]?.starter ? 'cut' : ''}"><th class="stick" scope="row">${playerLink(p.player, p.player.short)} <small>${p.starter ? p.player.pos : ''}</small></th>${cols.map((i) =>
      html`<td class="${t.box.names[i] === 'PTS' ? 'strong' : ''}">${p.stats[i]}</td>`)}</tr>`)}
    <tr class="total"><th class="stick" scope="row">Total</th>${cols.map((i) => html`<td>${t.box.totals?.[i]}</td>`)}</tr></tbody></table></div>
    ${dnp.length > 0 && html`<p class="hint pad">N'ont pas joué : ${dnp.map((p) => p.player.short).join(', ')}</p>`}</section>`;
}

function plays(g, q, all) {
  const qs = [...new Set(g.plays.map((p) => p.q))];
  const cur = qs.includes(q) ? q : qs.at(-1);
  const list = g.plays.filter((p) => p.q === cur && (all || p.scoring)).reverse();
  return html`<section class="panel"><div class="controls">
    ${seg('Période', qs.map((x) => [`#/match/${g.id}?vue=actions&q=${x}${all ? '&tout=1' : ''}`, quarter(x), x === cur]))}
    ${seg('Filtre', [[`#/match/${g.id}?vue=actions&q=${cur}`, 'Paniers', !all], [`#/match/${g.id}?vue=actions&q=${cur}&tout=1`, 'Toutes', all]])}</div>
    <p class="hint">Commentaires fournis en anglais par ESPN.</p>
    <ol class="plays">${list.map((p) => html`<li class="${p.scoring ? 'pt' : ''}"><time>${p.clock}</time>${p.team ? logo(p.team === g.home.id ? g.home.abbr : g.away.abbr, 22) : html`<span></span>`}<span lang="en">${p.text}</span><b>${p.scoring && `${p.a}–${p.h}`}</b></li>`)}</ol>
    ${!list.length && empty('Aucune action pour cette période.')}</section>`;
}

export default async function game([id], params) {
  const g = await api(`game/${id}`);
  const pre = g.status.state === 'pre';
  const tabs = [['resume', 'Résumé']];
  if (g.home.box?.players.some((p) => !p.dnp)) tabs.push(['box', 'Feuille de match']);
  if (g.plays.length) tabs.push(['actions', 'Actions']);
  const view = tabs.some(([k]) => k === params.get('vue')) ? params.get('vue') : 'resume';
  const nq = Math.max(4, g.home.periods.length);
  const side = (t) => html`<a class="mt-team" href="#/equipe/${t.id}">${logo(t.abbr, 72)}<b>${t.short}</b><small>${t.record}</small></a>`;
  const hasProb = g.winProb.length > 10;

  return {
    title: `${g.away.abbr} – ${g.home.abbr}`,
    nav: 'scores',
    body: html`
      <section class="match" style="--a:#${g.away.color || '888'};--h:#${g.home.color || '888'}">
        <h1 class="sr">${g.away.name} – ${g.home.name}</h1>
        ${side(g.away)}
        <div class="mt-mid"><span class="mt-status">${g.status.state === 'in' && html`<i class="live"></i>`}${pre ? (g.status.timeValid ? dateTime(g.date) : statusText(g.status, g.date)) : statusText(g.status, g.date)}</span>
          ${pre ? html`<span class="mt-score vs">à</span>` : html`<span class="mt-score"><span class="${g.home.winner ? 'lost' : ''}">${g.away.score}</span><i>–</i><span class="${g.away.winner ? 'lost' : ''}">${g.home.score}</span></span>`}
          <small>${[g.note, !pre && dateTime(g.date)].filter(Boolean).join(' · ')}</small></div>
        ${side(g.home)}
      </section>
      ${tabs.length > 1 && seg('Sections du match', tabs.map(([k, l]) => [`#/match/${g.id}?vue=${k}`, l, k === view]))}
      ${view === 'box' && html`${box(g.away)}${box(g.home)}<p class="hint">PD : passes décisives · INT : interceptions · CTR : contres · BP : balles perdues · LF : lancers francs · F : fautes</p>`}
      ${view === 'actions' && plays(g, Number(params.get('q')), params.has('tout'))}
      ${view === 'resume' && html`<div class="grid2">
        ${!pre && g.home.periods.length > 0 && html`<section class="panel flush wide"><h2>Score par quart-temps</h2><div class="scroll" tabindex="0" id="periods"><table class="periods"><thead><tr><th class="stick">Équipe</th>${Array.from({ length: nq }, (_, i) => html`<th>${quarter(i + 1)}</th>`)}<th>Total</th></tr></thead>
          <tbody>${[g.away, g.home].map((t) => html`<tr><th class="stick" scope="row">${logo(t.abbr, 22)} ${t.short}</th>${Array.from({ length: nq }, (_, i) => html`<td>${t.periods[i] ?? '–'}</td>`)}<td class="strong">${t.score}</td></tr>`)}</tbody></table></div></section>`}
        ${hasProb && html`<section class="panel wide"><h2>Probabilité de victoire</h2><div class="chart" id="prob"></div></section>`}
        <div class="col side">${leaders(g)}${g.status.state !== 'post' && injuries(g)}${series(g)}
        <section class="panel"><h2>Infos</h2><dl class="facts">
          <div><dt>Salle</dt><dd>${[g.venue, g.venue?.includes(g.city) ? null : g.city].filter(Boolean).join(', ') || '–'}</dd></div>
          ${g.attendance && html`<div><dt>Spectateurs</dt><dd>${n0(g.attendance)}</dd></div>`}
          ${g.officials.length > 0 && html`<div><dt>Arbitres</dt><dd>${g.officials.join(', ')}</dd></div>`}</dl></section></div>
        <div class="col">${compare(g, pre ? COMPARE_PRE : COMPARE)}</div></div>`}`,
    refresh: g.status.state === 'in' ? 15 : pre ? 60 : 0,
    mount(root) {
      const el = root.querySelector('#prob');
      return el ? winProbChart(el, g) : undefined;
    },
  };
}
