import { html, api, favs, face, logo } from './lib.js';
import scores from './views/scores.js';
import game from './views/game.js';
import standings from './views/standings.js';
import stats from './views/stats.js';
import { teams, team } from './views/teams.js';
import player from './views/player.js';
import news from './views/news.js';

const ROUTES = { scores, match: game, classement: standings, stats, equipes: teams, equipe: team, joueur: player, actus: news };
const main = document.getElementById('main');
let run = 0, timer, cleanup, lastBody = '', lastPath = '';

function parse() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [name, ...args] = path.split('/').filter(Boolean);
  const known = Object.hasOwn(ROUTES, name || '') && (!['match', 'equipe', 'joueur'].includes(name) || /^\d+$/.test(args[0]));
  return known ? { name, args, params: new URLSearchParams(query), path } : { name: 'scores', args: [], params: new URLSearchParams(), path: 'scores' };
}

/** Remplace le contenu en conservant défilement des tableaux et focus lors d'une actualisation. */
function paint(body, keep) {
  const scrolls = keep ? [...main.querySelectorAll('.scroll[id]')].map((e) => [e.id, e.scrollLeft, e.scrollTop]) : [];
  const active = keep && main.contains(document.activeElement) ? document.activeElement : null;
  const sel = active && (active.id ? `#${CSS.escape(active.id)}` : active.getAttribute('href') ? `a[href="${CSS.escape(active.getAttribute('href'))}"]` : null);
  main.innerHTML = body;
  for (const [id, l, t] of scrolls) { const e = document.getElementById(id); if (e) { e.scrollLeft = l; e.scrollTop = t; } }
  if (sel) main.querySelector(sel)?.focus({ preventScroll: true });
}

async function show(refresh = false) {
  const id = ++run;
  clearTimeout(timer);
  const r = parse();
  const samePage = r.path === lastPath;
  if (!refresh) {
    main.setAttribute('aria-busy', 'true');
    if (!samePage) window.scrollTo(0, 0);
  }
  try {
    const v = await ROUTES[r.name](r.args, r.params);
    if (id !== run) return; // une navigation plus récente a pris le relais
    const body = String(v.body);
    if (!refresh || body !== lastBody) {
      cleanup?.();
      paint(body, refresh || samePage);
      cleanup = v.mount?.(main);
      lastBody = body;
    }
    lastPath = r.path;
    document.title = `${v.title} · Parquet`;
    const nav = v.nav || r.name;
    document.querySelectorAll('[data-nav]').forEach((a) => (a.dataset.nav === nav ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (v.refresh) timer = setTimeout(tick, v.refresh * 1000);
  } catch (err) {
    if (id !== run) return;
    console.error(err);
    if (refresh) { timer = setTimeout(tick, 30000); return; } // on garde l'affichage et on réessaie
    cleanup?.(); cleanup = undefined; lastBody = ''; lastPath = '';
    main.innerHTML = html`<div class="empty"><p>${err.status === 404 ? 'Cette page est introuvable.' : err.message}</p><button class="btn" id="retry">Réessayer</button></div>`;
    document.getElementById('retry').addEventListener('click', () => show());
  } finally {
    if (id === run) main.removeAttribute('aria-busy');
  }
}
let missed = false;
function tick() { if (document.hidden) missed = true; else show(true); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && missed) { missed = false; show(true); } });
window.addEventListener('hashchange', () => { missed = false; dialog.close(); show(); });

// Photo ou logo manquant : on retire l'image, les initiales restent visibles dessous.
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);

document.querySelector('.skip').addEventListener('click', (e) => { e.preventDefault(); main.focus(); });

main.addEventListener('click', (e) => {
  const b = e.target.closest('[data-fav]');
  if (b) b.setAttribute('aria-pressed', String(favs.toggle(b.dataset.fav)));
});
main.addEventListener('change', (e) => {
  const key = e.target.dataset.param;
  if (!key) return;
  const r = parse();
  if (e.target.value) r.params.set(key, e.target.value); else r.params.delete(key);
  r.params.delete('page');
  location.hash = `#/${r.path}?${r.params}`;
});

document.getElementById('toggle-theme').addEventListener('click', () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch { /* stockage indisponible */ }
});

// --- Recherche ---
const dialog = document.getElementById('search'), input = document.getElementById('q'), results = document.getElementById('results');
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
let searchTimer, searchRun = 0;
document.getElementById('open-search').addEventListener('click', () => { input.value = ''; results.innerHTML = ''; dialog.showModal(); input.focus(); });
dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('#results a')) dialog.close(); });
dialog.querySelector('form').addEventListener('submit', (e) => {
  if (e.submitter && e.submitter !== document.activeElement && document.activeElement === input) {
    e.preventDefault(); // Entrée dans le champ : ouvrir le premier résultat
    results.querySelector('a')?.click();
  }
});
input.addEventListener('input', () => {
  clearTimeout(searchTimer);
  const id = ++searchRun, q = plain(input.value.trim());
  if (q.length < 2) { results.innerHTML = ''; return; }
  searchTimer = setTimeout(async () => {
    try {
      const [players, st] = await Promise.all([api(`search?q=${encodeURIComponent(q)}`), api('standings')]);
      if (id !== searchRun) return;
      const found = st.rows.filter((r) => plain(r.team.name).includes(q)).slice(0, 5);
      results.innerHTML = found.length + players.length
        ? html`<ul class="plain">${found.map((r) => html`<li><a href="#/equipe/${r.team.id}">${logo(r.team.abbr, 36)}<span>${r.team.name}<small>Équipe</small></span></a></li>`)}${players.map((p) =>
          html`<li><a href="#/joueur/${p.id}">${face(p, 36)}<span>${p.name}<small>${p.team?.name || 'Sans équipe'}</small></span></a></li>`)}</ul>`
        : html`<p class="muted">Aucun résultat.</p>`;
    } catch (err) {
      if (id === searchRun) results.innerHTML = html`<p class="muted">${err.message}</p>`;
    }
  }, 250);
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Service worker indisponible', e));
show();
