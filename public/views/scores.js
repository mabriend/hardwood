import { html, api, logo, favs, statusText, dayLong, dayShort, ymdToDate, dateToYmd, addDays, usToday, empty } from '../lib.js';

export function gameCard(g, fav = false) {
  const { state } = g.status;
  const row = (t) => {
    const top = t.leaders?.find((l) => l.stat === 'points');
    return html`<div class="gc-row ${state === 'post' && !t.winner ? 'lost' : ''}" style="--team:#${t.color || '888'}">
      ${logo(t.abbr, 36)}
      <span class="gc-team"><b>${t.short}</b><small>${state === 'pre' || !top?.player.short ? t.record : `${top.player.short}, ${top.value} pts`}</small></span>
      <span class="gc-score">${state === 'pre' ? '' : t.score}</span></div>`;
  };
  // Un match du soir aux États-Unis tombe souvent le lendemain en Europe : on l'indique.
  return html`<a class="game ${state}" href="#/match/${g.id}">
    <span class="gc-status">${state === 'in' && html`<i class="live"></i>`}${state === 'pre' && g.status.timeValid && html`<span>${dayShort(g.date)}</span>`}<b>${statusText(g.status, g.date)}</b>${fav && html`<em>Équipe suivie</em>`}</span>
    ${row(g.away)}${row(g.home)}
    ${g.note && html`<small class="gc-note">${g.note}</small>`}</a>`;
}

export default async function scores([date]) {
  if (date && !/^\d{8}$/.test(date)) date = undefined;
  const data = await api(`scores${date ? `?date=${date}` : ''}`);
  const day = date || data.date?.replaceAll('-', '') || usToday();
  const mine = favs.all();
  const isFav = (g) => mine.has(g.home.id) || mine.has(g.away.id);
  const rank = (g) => (isFav(g) ? 0 : 10) + ({ in: 0, pre: 1, post: 2 }[g.status.state] ?? 3);
  const games = data.games.map((g, i) => [g, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([g]) => g);
  const live = games.some((g) => g.status.state === 'in');
  const today = usToday();

  return {
    title: 'Scores',
    body: html`
      <div class="head"><h1>${dayLong(ymdToDate(day))}</h1>
        <div class="controls"><label class="field"><span>Date</span><input type="date" id="pick" value="${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}"></label>
        ${day !== today && html`<a class="btn" href="#/scores/${today}">Aujourd'hui</a>`}</div></div>
      <nav class="days" aria-label="Choisir un jour">
        <a href="#/scores/${addDays(day, -1)}" aria-label="Jour précédent" class="arrow">‹</a>
        ${[-3, -2, -1, 0, 1, 2, 3].map((n) => {
          const d = addDays(day, n), [w, num] = dayShort(ymdToDate(d)).split(' ');
          return html`<a href="#/scores/${d}" ${n === 0 ? html`aria-current="date"` : ''} class="${d === today ? 'today' : ''}"><small>${w}</small>${num}</a>`;
        })}
        <a href="#/scores/${addDays(day, 1)}" aria-label="Jour suivant" class="arrow">›</a>
      </nav>
      ${games.length ? html`<div class="games">${games.map((g) => gameCard(g, isFav(g)))}</div>` : empty('Aucun match ce jour-là. Essayez une autre date.')}
      <p class="hint">Les matchs sont classés par jour américain ; les heures sont celles de votre fuseau.</p>`,
    refresh: live ? 15 : games.some((g) => g.status.state === 'pre') ? 60 : 0,
    mount(root) {
      root.querySelector('#pick').addEventListener('change', (e) => {
        if (e.target.value) location.hash = `#/scores/${dateToYmd(new Date(`${e.target.value}T12:00`))}`;
      });
    },
  };
}
