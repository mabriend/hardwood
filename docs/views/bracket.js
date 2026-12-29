import { html, api, logo, spoiler, revealBtn, seasonSelect, sectionTabs, dateTime, dayNum, time, empty } from '../lib.js';

const ROUND = ['First round', 'Conference semifinals', 'Conference finals'];

function side(t, m) {
  if (!t) return html`<span class="bk-t tbd"><i class="bk-s"></i><span>TBD</span></span>`;
  if (!t.team) return html`<span class="bk-t tbd"><i class="bk-s">${t.seed}</i><span>${t.label}</span></span>`;
  const lost = m.over && t.wins < 4;
  return html`<span class="bk-t ${lost ? 'out-t' : ''}"><i class="bk-s">${t.seed}</i>${logo(t.team.abbr, 22)}<span><abbr title="${t.team.name}">${t.team.abbr}</abbr></span>${t.wins !== null && html`<b>${t.wins}</b>`}</span>`;
}

function matchup(m, name) {
  const body = html`${m.teams.map((t) => side(t, m))}${m.next && html`<small>${m.next.state === 'in' ? html`<i class="live"></i> <span>Live</span>` : m.next.timeValid ? `${dayNum(m.next.date)}, ${time(m.next.date)}` : dayNum(m.next.date)}</small>`}`;
  const label = `${name}: ${m.teams.map((t) => t?.team?.name || t?.label || 'to be decided').join(' – ')}`;
  return html`<li class="bk-m">${m.gameId ? html`<a class="bk-box" href="#/game/${m.gameId}" aria-label="${label}, ${m.teams.map((t) => t.wins).join('–')}">${body}</a>` : html`<div class="bk-box">${body}</div>`}</li>`;
}

const conference = (rounds, name, cls) => html`<section class="bk-conf ${cls}"><h2>${name}</h2><div class="bk-rounds">${rounds.map((r, i) =>
  html`<ol class="bk-r r${i}" aria-label="${name}, ${ROUND[i]}">${r.map((m) => matchup(m, ROUND[i]))}</ol>`)}</div></section>`;

const playInGame = (g) => {
  const body = html`<small>${g.conf} · ${g.title}</small>${g.teams.map((t) => html`<span class="bk-t ${g.state === 'post' && !t.winner ? 'out-t' : ''}"><i class="bk-s">${t.seed}</i>${logo(t.team.abbr, 22)}<span>${t.team.short}</span>${t.score != null && html`<b>${t.score}</b>`}</span>`)}${g.state === 'pre' && html`<small>${dateTime(g.date)}</small>`}`;
  return g.id ? html`<a class="bk-box" href="#/game/${g.id}">${body}</a>` : html`<div class="bk-box">${body}</div>`;
};

export default async function bracket(_, params) {
  const season = params.get('season');
  const b = await api(`bracket${season ? `?season=${season}` : ''}`);
  const hide = b.started && spoiler.hidden('bracket', 'post');
  let content;
  if (hide) {
    content = html`<div class="empty"><p>The bracket is hidden because it gives away playoff results.</p><p>${revealBtn('bracket', 'Reveal the bracket')}</p></div>`;
  } else if (!b.available || !b.west[0].some((m) => m.teams.some(Boolean))) {
    content = empty('The bracket is not available for this season.');
  } else {
    content = html`${!b.started && html`<p class="hint">Projection: this is what the playoffs would look like if the regular season ended today.</p>`}
      <div class="bracket">${conference(b.west, 'West', 'west')}
        <section class="bk-final"><h2>NBA Finals</h2><ol>${matchup(b.final, 'NBA Finals')}</ol>${b.champion && html`<p class="champ">${logo(b.champion.abbr, 72)}<small>Champions</small><b>${b.champion.name}</b></p>`}</section>
        ${conference(b.east, 'East', 'east')}</div>
      ${b.playIn.length > 0 && html`<section class="panel"><h2>Play-in tournament</h2><div class="bk-playin">${b.playIn.map(playInGame)}</div>
        <p class="hint">The winner of 7th vs 8th takes the 7th seed. The loser then plays the winner of 9th vs 10th for the 8th seed.</p></section>`}`;
  }
  return {
    title: 'Playoff bracket',
    nav: 'standings',
    body: html`<div class="head"><h1>Playoff bracket</h1><div class="controls">${sectionTabs('bracket', season)}${seasonSelect(b.seasons, b.season)}</div></div>${content}`,
    refresh: b.live ? 60 : 0,
  };
}
