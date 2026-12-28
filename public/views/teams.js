import { html, api, logo, favs, favBtn, playerLink, face, statusText, dayShort, division, confName, injStatus, injPart, ord, n1, signed, streak, seg } from '../lib.js';

export async function teams() {
  const { rows } = await api('standings');
  const mine = favs.all();
  const divs = [...new Set(rows.map((r) => `${r.conf}|${r.div}`))];
  return {
    title: 'Équipes',
    body: html`<div class="head"><h1>Équipes</h1></div><p class="hint">L'étoile place les matchs d'une équipe en tête des scores, sur cet appareil.</p>
      <div class="divs">${divs.map((k) => {
        const [conf, div] = k.split('|');
        return html`<section class="panel"><h2>${division(div)}<small>${confName(conf)}</small></h2><ul class="teams">${rows.filter((r) => r.conf === conf && r.div === div).sort((a, b) => b.pct - a.pct).map((r) =>
          html`<li>${logo(r.team.abbr, 40)}<a href="#/equipe/${r.team.id}"><b>${r.team.name}</b><small>${r.w}–${r.l}</small></a>${favBtn(r.team, mine.has(r.team.id))}</li>`)}</ul></section>`;
      })}</div>`,
  };
}

const VIEWS = [['apercu', 'Aperçu'], ['effectif', 'Effectif'], ['calendrier', 'Calendrier']];

export async function team([id], params) {
  const [t, st] = await Promise.all([api(`team/${id}`), api('standings').catch(() => ({ rows: [] }))]);
  const row = st.rows.find((r) => r.team.id === id);
  const view = VIEWS.some(([k]) => k === params.get('vue')) ? params.get('vue') : 'apercu';
  const game = (g) => {
    const home = g.home.id === id, us = home ? g.home : g.away, them = home ? g.away : g.home, done = g.status.state === 'post' && us.score !== null;
    return html`<li><a class="sched" href="#/match/${g.id}"><small>${dayShort(g.date)}</small><span>${home ? 'vs' : 'à'} ${logo(them.abbr, 24)} ${them.short}</span>
      ${done ? html`<b><i class="wl ${us.winner ? 'w' : 'l'}">${us.winner ? 'V' : 'D'}</i>${us.score}–${them.score}</b>` : html`<b>${statusText(g.status, g.date)}</b>`}</a></li>`;
  };
  const past = t.schedule.filter((g) => g.status.state === 'post'), next = t.schedule.filter((g) => g.status.state !== 'post');
  const list = (games, msg) => (games.length ? html`<ul class="plain">${games.map(game)}</ul>` : html`<p class="muted">${msg}</p>`);
  const tile = (label, value) => html`<div class="tile"><small>${label}</small><b>${value}</b></div>`;

  let content;
  if (view === 'effectif') {
    content = html`<section class="panel flush"><div class="scroll" tabindex="0" id="roster"><table><thead><tr><th class="stick">Joueur</th><th>N°</th><th>Poste</th><th>Âge</th><th>Taille</th><th>Poids</th><th>Exp.</th><th class="left">Université</th></tr></thead>
      <tbody>${t.players.map((p) => html`<tr><th class="stick" scope="row"><span class="tm">${face(p, 34)}<span>${playerLink(p)}${p.injury && p.injury !== 'Active' && html`<small class="warn">${injStatus(p.injury)}</small>`}</span></span></th><td>${p.jersey ?? '–'}</td><td>${p.pos}</td><td>${p.age ?? '–'}</td><td>${p.height ? `${(p.height * 0.0254).toFixed(2).replace('.', ',')} m` : '–'}</td><td>${p.weight ? `${Math.round(p.weight * 0.4536)} kg` : '–'}</td><td>${p.exp === 0 ? 'Rookie' : p.exp === null ? '–' : `${p.exp} ${p.exp > 1 ? 'ans' : 'an'}`}</td><td class="left">${p.college || '–'}</td></tr>`)}</tbody></table></div></section>`;
  } else if (view === 'calendrier') {
    content = html`<div class="grid2"><section class="panel"><h2>À venir</h2>${list(next, 'Aucun match programmé.')}</section><section class="panel"><h2>Résultats</h2>${list([...past].reverse(), 'Aucun match joué.')}</section></div>`;
  } else {
    content = html`${row && html`<div class="tiles">${tile('10 derniers', row.l10 || '–')}${tile('Série', streak(row.streak))}${tile('Points marqués', n1(row.pf))}${tile('Points encaissés', n1(row.pa))}${tile('Différence', signed(row.diff))}${tile('Domicile', row.home || '–')}${tile('Extérieur', row.road || '–')}</div>`}
      <div class="grid2"><section class="panel"><h2>Prochains matchs</h2>${list(next.slice(0, 5), 'Aucun match programmé.')}</section>
      <section class="panel"><h2>Derniers résultats</h2>${list(past.slice(-5).reverse(), 'Aucun match joué.')}</section>
      <section class="panel wide"><h2>Blessures et absences</h2>${t.injuries.length ? html`<ul class="plain inj">${t.injuries.map(injuryRow)}</ul>` : html`<p class="muted">Aucune absence signalée.</p>`}</section></div>`;
  }
  return {
    title: t.team.name,
    nav: 'equipes',
    body: html`<section class="hero" style="--team:#${t.team.color || '888'}">${logo(t.team.abbr, 88)}<div><h1>${t.team.name}</h1>
      <p>${[row ? `${row.w}–${row.l}` : t.team.record, row?.seed && `${ord(row.seed)} à l'${row.conf === 'East' ? 'Est' : 'Ouest'}`, t.coach && `Coach : ${t.coach}`].filter(Boolean).join(' · ')}</p></div>${favBtn(t.team, favs.all().has(id))}</section>
      ${seg("Sections de l'équipe", VIEWS.map(([k, l]) => [`#/equipe/${id}?vue=${k}`, l, k === view]))}${content}`,
  };
}

export const injuryRow = (i) => html`<li>${face(i.player, 40)}<span><b>${playerLink(i.player)}</b><small>${[injPart(i.part), i.returnDate && `retour estimé : ${dayShort(`${i.returnDate}T12:00`)}`].filter(Boolean).join(' · ')}</small></span><em class="badge ${i.status === 'Out' ? 'out' : 'dtd'}">${injStatus(i.status)}</em></li>`;
