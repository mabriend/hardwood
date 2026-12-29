import { html, api, spoiler, logo, favs, favBtn, playerLink, face, statusText, dayShort, confName, injStatus, injPart, ord, n1, signed, dash, height, weight, seg } from '../lib.js';

export async function teams() {
  const { rows } = await api('standings');
  const mine = favs.all();
  const divs = [...new Set(rows.map((r) => `${r.conf}|${r.div}`))];
  return {
    title: 'Teams',
    body: html`<div class="head"><h1>Teams</h1></div><p class="hint">Star a team to put its games first on the scores page, on this device.</p>
      <div class="divs">${divs.map((k) => {
        const [conf, div] = k.split('|');
        return html`<section class="panel"><h2>${div}<small>${confName(conf)}</small></h2><ul class="teams">${rows.filter((r) => r.conf === conf && r.div === div).sort((a, b) => b.pct - a.pct).map((r) =>
          html`<li>${logo(r.team.abbr, 40)}<a href="#/team/${r.team.id}"><b>${r.team.name}</b><small>${r.w}–${r.l}</small></a>${favBtn(r.team, mine.has(r.team.id))}</li>`)}</ul></section>`;
      })}</div>`,
  };
}

const VIEWS = [['overview', 'Overview'], ['roster', 'Roster'], ['schedule', 'Schedule']];

export async function team([id], params) {
  const [t, st] = await Promise.all([api(`team/${id}`), api('standings').catch(() => ({ rows: [] }))]);
  const row = st.rows.find((r) => r.team.id === id);
  const view = VIEWS.some(([k]) => k === params.get('view')) ? params.get('view') : 'overview';
  const game = (g) => {
    const home = g.home.id === id, us = home ? g.home : g.away, them = home ? g.away : g.home, hide = spoiler.hidden(g.id, g.status.state), done = g.status.state === 'post' && us.score !== null && !hide;
    return html`<li><a class="sched" href="#/game/${g.id}"><small>${dayShort(g.date)}</small><span>${home ? 'vs' : '@'} ${logo(them.abbr, 24)} ${them.short}</span>
      ${done ? html`<b><i class="wl ${us.winner ? 'w' : 'l'}">${us.winner ? 'W' : 'L'}</i>${us.score}–${them.score}</b>` : html`<b>${statusText(g.status, g.date, hide)}</b>`}</a></li>`;
  };
  const past = t.schedule.filter((g) => g.status.state === 'post'), next = t.schedule.filter((g) => g.status.state !== 'post');
  const list = (games, msg) => (games.length ? html`<ul class="plain">${games.map(game)}</ul>` : html`<p class="muted">${msg}</p>`);
  const tile = (label, value) => html`<div class="tile"><small>${label}</small><b>${value}</b></div>`;

  let content;
  if (view === 'roster') {
    content = html`<section class="panel flush"><div class="scroll" tabindex="0" id="roster"><table><thead><tr><th class="stick">Player</th><th>No.</th><th>Pos</th><th>Age</th><th>Height</th><th>Weight</th><th>Exp</th><th class="left">College</th></tr></thead>
      <tbody>${t.players.map((p) => html`<tr><th class="stick" scope="row"><span class="tm">${face(p, 34)}<span>${playerLink(p)}${p.injury && p.injury !== 'Active' && html`<small class="warn">${injStatus(p.injury)}</small>`}</span></span></th><td>${p.jersey ?? '–'}</td><td>${p.pos}</td><td>${p.age ?? '–'}</td><td>${dash(height(p.height))}</td><td>${dash(weight(p.weight))}</td><td>${p.exp === 0 ? 'Rookie' : p.exp === null ? '–' : `${p.exp} ${p.exp > 1 ? 'yrs' : 'yr'}`}</td><td class="left">${p.college || '–'}</td></tr>`)}</tbody></table></div></section>`;
  } else if (view === 'schedule') {
    content = html`<div class="grid2"><section class="panel"><h2>Upcoming</h2>${list(next, 'No games scheduled.')}</section><section class="panel"><h2>Results</h2>${list([...past].reverse(), 'No games played.')}</section></div>`;
  } else {
    content = html`${row && html`<div class="tiles">${!spoiler.on() && html`${tile('Last 10', row.l10 || '–')}${tile('Streak', dash(row.streak))}`}${tile('Points per game', n1(row.pf))}${tile('Points allowed', n1(row.pa))}${tile('Point differential', signed(row.diff))}${tile('Home', row.home || '–')}${tile('Away', row.road || '–')}</div>`}
      <div class="grid2"><section class="panel"><h2>Next games</h2>${list(next.slice(0, 5), 'No games scheduled.')}</section>
      <section class="panel"><h2>Recent results</h2>${list(past.slice(-5).reverse(), 'No games played.')}</section>
      <section class="panel wide"><h2>Injury report</h2>${t.injuries.length ? html`<ul class="plain inj">${t.injuries.map(injuryRow)}</ul>` : html`<p class="muted">No injuries reported.</p>`}</section></div>`;
  }
  return {
    title: t.team.name,
    nav: 'teams',
    body: html`<section class="hero" style="--team:#${t.team.color || '888'}">${logo(t.team.abbr, 88)}<div><h1>${t.team.name}</h1>
      <p>${[row ? `${row.w}–${row.l}` : t.team.record, row?.seed && `${ord(row.seed)} in the ${row.conf}`, t.coach && `Coach: ${t.coach}`].filter(Boolean).join(' · ')}</p></div>${favBtn(t.team, favs.all().has(id))}</section>
      ${seg('Team sections', VIEWS.map(([k, l]) => [`#/team/${id}?view=${k}`, l, k === view]))}${content}`,
  };
}

export const injuryRow = (i) => html`<li>${face(i.player, 40)}<span><b>${playerLink(i.player)}</b><small>${[injPart(i.part), i.returnDate && `expected back ${dayShort(`${i.returnDate}T12:00`)}`].filter(Boolean).join(' · ')}</small></span><em class="badge ${i.status === 'Out' ? 'out' : 'dtd'}">${injStatus(i.status)}</em></li>`;
