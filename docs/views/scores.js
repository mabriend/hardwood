import { html, api, logo, favs, spoiler, revealBtn, highlightsLink, statusText, dayLong, dayShort, weekday, ymdToDate, dateToYmd, addDays, usToday, seg, empty } from '../lib.js';

export function gameCard(g, fav, videos) {
  const { state } = g.status;
  const hide = spoiler.hidden(g.id, state);
  const video = highlightsLink(g, videos);
  const row = (t) => {
    const top = t.leaders?.find((l) => l.stat === 'points');
    return html`<div class="gc-row ${state === 'post' && !hide && !t.winner ? 'lost' : ''}" style="--team:#${t.color || '888'}">
      ${logo(t.abbr, 36)}
      <span class="gc-team"><b>${t.short}</b><small>${hide ? '' : state === 'pre' || !top?.player.short ? t.record : `${top.player.short}, ${top.value} pts`}</small></span>
      <span class="gc-score">${state === 'pre' ? '' : hide ? '–' : t.score}</span></div>`;
  };
  // A US evening game often falls on the next day in Europe, so show the day.
  return html`<div class="game-wrap ${hide ? 'hid' : ''} ${hide || video ? 'acts' : ''}"><a class="game ${state}" href="#/game/${g.id}">
    <span class="gc-status">${state === 'in' && html`<i class="live"></i>`}${state === 'pre' && g.status.timeValid && html`<span>${dayShort(g.date)}</span>`}<b>${statusText(g.status, g.date, hide)}</b>${fav && html`<em>Following</em>`}</span>
    ${row(g.away)}${row(g.home)}
    ${g.note && html`<small class="gc-note">${g.note}</small>`}</a>${(hide || video) && html`<div class="gc-actions">${hide && revealBtn(g.id, html`Reveal<span class="sr"> ${g.away.short} – ${g.home.short}</span>`)}${video}</div>`}</div>`;
}

// --- Shared with the "Five of the night" page ---
/** `latest`: nothing is finished yet on this day, so the five opens on the latest day that has one. */
export const dayControls = (day, page, latest = false) => html`<div class="controls">${seg('Section', [
  [`#/scores/${day}`, 'Games', page === 'scores'], [latest ? '#/five' : `#/five/${day}`, 'Best five', page === 'five']])}
  <label class="field"><span>Date</span><input type="date" id="pick" value="${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}"></label>
  ${day !== usToday() && html`<a class="btn" href="#/${page}/${usToday()}">Today</a>`}</div>`;
export const dayNav = (day, page) => html`<nav class="days" aria-label="Choose a day">
        <a href="#/${page}/${addDays(day, -1)}" aria-label="Previous day" class="arrow">‹</a>
        ${[-3, -2, -1, 0, 1, 2, 3].map((n) => {
          const d = addDays(day, n), date = ymdToDate(d);
          return html`<a href="#/${page}/${d}" ${n === 0 ? html`aria-current="date"` : ''} class="${d === usToday() ? 'today' : ''}"><small>${weekday(date)}</small>${date.getDate()}</a>`;
        })}
        <a href="#/${page}/${addDays(day, 1)}" aria-label="Next day" class="arrow">›</a>
      </nav>`;
export const onPick = (root, page) => root.querySelector('#pick').addEventListener('change', (e) => {
  if (e.target.value) location.hash = `#/${page}/${dateToYmd(new Date(`${e.target.value}T12:00`))}`;
});

export default async function scores([date]) {
  if (date && !/^\d{8}$/.test(date)) date = undefined;
  const [data, videos] = await Promise.all([api(`scores${date ? `?date=${date}` : ''}`), api('highlights')]);
  const day = date || data.date?.replaceAll('-', '') || usToday();
  const mine = favs.all();
  const isFav = (g) => mine.has(g.home.id) || mine.has(g.away.id);
  const rank = (g) => (isFav(g) ? 0 : 10) + ({ in: 0, pre: 1, post: 2 }[g.status.state] ?? 3);
  const games = data.games.map((g, i) => [g, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([g]) => g);
  const live = games.some((g) => g.status.state === 'in');

  return {
    title: 'Scores',
    body: html`
      <div class="head"><h1>${dayLong(ymdToDate(day))}</h1>${dayControls(day, 'scores', !date && !games.some((g) => g.status.state === 'post'))}</div>
      ${dayNav(day, 'scores')}
      ${spoiler.on() && html`<p class="hint">Scores are hidden. Reveal them game by game, or tap the eye at the top to show them all.</p>`}
      ${games.length ? html`<div class="games">${games.map((g) => gameCard(g, isFav(g), videos))}</div>` : empty('No games on this day. Try another date.')}
      <p class="hint">Games are listed by US date; times are in your own time zone.</p>`,
    refresh: live ? 15 : games.some((g) => g.status.state === 'pre') ? 60 : 0,
    mount: (root) => onPick(root, 'scores'),
  };
}
