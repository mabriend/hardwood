// Graphiques SVG dessinés à la largeur réelle du conteneur, pour garder des textes lisibles sur mobile.
import { html, quarter, n1, dayShort } from './lib.js';

function tooltip(el) {
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  el.append(tip);
  return {
    show(content, x) {
      tip.innerHTML = content;
      tip.hidden = false;
      const max = el.clientWidth - tip.offsetWidth;
      tip.style.left = `${Math.max(0, Math.min(max, x - tip.offsetWidth / 2))}px`;
    },
    hide() { tip.hidden = true; },
  };
}

/** Redessine à chaque changement de largeur ; renvoie une fonction de nettoyage. */
function responsive(el, draw) {
  let width = 0;
  const ro = new ResizeObserver(() => {
    if (el.clientWidth && el.clientWidth !== width) { width = el.clientWidth; draw(width); }
  });
  ro.observe(el);
  return () => ro.disconnect();
}

/** Survol, toucher et flèches du clavier partagent la même sélection d'index. */
function interact(el, svg, count, indexAt, select, clear) {
  let cur = -1;
  const go = (i) => { cur = Math.max(0, Math.min(count - 1, i)); select(cur); };
  svg.addEventListener('pointermove', (e) => go(indexAt(e.clientX - svg.getBoundingClientRect().left)));
  svg.addEventListener('pointerdown', (e) => go(indexAt(e.clientX - svg.getBoundingClientRect().left)));
  svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') clear(); });
  svg.addEventListener('blur', clear);
  svg.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    go(cur < 0 ? (step > 0 ? 0 : count - 1) : cur + step * (count > 60 ? 5 : 1));
  });
}

const elapsed = (q, clock) => {
  const parts = String(clock || '0').split(':').map(Number);
  const left = parts.length === 2 ? parts[0] * 60 + parts[1] : parts[0];
  return q <= 4 ? q * 720 - left : 2880 + (q - 4) * 300 - left;
};

export function winProbChart(el, g) {
  const pts = g.winProb.map(([i, p]) => ({ play: g.plays[i], p, t: elapsed(g.plays[i].q, g.plays[i].clock) }))
    .sort((a, b) => a.t - b.t); // ESPN livre parfois des actions dans le désordre
  const lastQ = Math.max(4, ...pts.map((d) => d.play.q || 0));
  const total = 2880 + (lastQ - 4) * 300;
  return responsive(el, (W) => {
    const H = 220, L = 46, R = 10, T = 10, B = 24;
    const x = (t) => L + (t / total) * (W - L - R);
    const y = (p) => T + (1 - p) * (H - T - B);
    const starts = Array.from({ length: lastQ }, (_, i) => (i < 4 ? i * 720 : 2880 + (i - 4) * 300));
    el.innerHTML = html`<svg width="${W}" height="${H}" tabindex="0" role="img" aria-label="Probabilité de victoire de ${g.home.name} au fil du match">
      ${[1, 0.5, 0].map((p) => html`<line class="${p === 0.5 ? 'mid' : 'grid'}" x1="${L}" x2="${W - R}" y1="${y(p)}" y2="${y(p)}"/>`)}
      <text x="0" y="${y(1) + 10}">${g.home.abbr}</text><text x="0" y="${y(0.5) + 4}">50 %</text><text x="0" y="${y(0)}">${g.away.abbr}</text>
      ${starts.map((s, i) => html`${i > 0 && html`<line class="grid" x1="${x(s)}" x2="${x(s)}" y1="${T}" y2="${H - B}"/>`}<text x="${x(s) + 4}" y="${H - 6}">${i < 4 ? quarter(i + 1) : `P${i - 3}`}</text>`)}
      <polyline class="line" points="${pts.map((d) => `${x(d.t).toFixed(1)},${y(d.p).toFixed(1)}`).join(' ')}"/>
      <g class="cross" visibility="hidden"><line y1="${T}" y2="${H - B}"/><circle r="5"/></g></svg>`;
    const svg = el.querySelector('svg'), cross = el.querySelector('.cross'), tip = tooltip(el);
    interact(el, svg, pts.length, (px) => {
      const t = ((px - L) / (W - L - R)) * total;
      let best = 0;
      pts.forEach((d, i) => { if (Math.abs(d.t - t) < Math.abs(pts[best].t - t)) best = i; });
      return best;
    }, (i) => {
      const d = pts[i], fav = d.p >= 0.5 ? g.home : g.away;
      cross.setAttribute('visibility', 'visible');
      cross.setAttribute('transform', `translate(${x(d.t)},0)`);
      cross.querySelector('circle').setAttribute('cy', y(d.p));
      tip.show(html`<b>${fav.abbr} ${Math.round(Math.max(d.p, 1 - d.p) * 100)} %</b><br>${quarter(d.play.q)} · ${d.play.clock}<br>${g.away.abbr} ${d.play.a} – ${d.play.h} ${g.home.abbr}`, x(d.t));
    }, () => { cross.setAttribute('visibility', 'hidden'); tip.hide(); });
  });
}

/** Barres match par match, du plus ancien au plus récent. */
export function gameBars(el, games, label) {
  const avg = games.reduce((s, g) => s + g.value, 0) / games.length;
  const top = Math.max(5, ...games.map((g) => g.value));
  const stepY = top > 40 ? 20 : top > 15 ? 10 : 5;
  const max = Math.ceil(top / stepY) * stepY;
  return responsive(el, (W) => {
    const H = 200, L = 26, R = 4, T = 10, B = 22;
    const slot = (W - L - R) / games.length, w = Math.min(24, slot - 4);
    const y = (v) => T + (1 - v / max) * (H - T - B);
    const ticks = Array.from({ length: max / stepY + 1 }, (_, i) => i * stepY);
    const bar = (v, i) => {
      const x0 = L + slot * i + (slot - w) / 2, h = y(0) - y(v), r = Math.min(4, h);
      return `M${x0},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${h - r}z`;
    };
    el.innerHTML = html`<svg width="${W}" height="${H}" tabindex="0" role="img" aria-label="${label} sur les ${games.length} derniers matchs, moyenne ${n1(avg)}">
      ${ticks.map((t) => html`<line class="grid" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text x="0" y="${y(t) + 4}">${t}</text>`)}
      ${games.map((g, i) => html`<path class="bar" d="${bar(g.value, i)}"/>${slot > 30 && html`<text class="mid-label" x="${L + slot * (i + 0.5)}" y="${H - 6}">${g.opp.abbr}</text>`}`)}
      <line class="avg" x1="${L}" x2="${W - R}" y1="${y(avg)}" y2="${y(avg)}"/></svg>`;
    const svg = el.querySelector('svg'), bars = el.querySelectorAll('.bar'), tip = tooltip(el);
    const clear = () => { bars.forEach((b) => b.classList.remove('dim')); tip.hide(); };
    interact(el, svg, games.length, (px) => Math.floor((px - L) / slot), (i) => {
      bars.forEach((b, k) => b.classList.toggle('dim', k !== i));
      const g = games[i];
      tip.show(html`<b>${g.value} ${label.toLowerCase()}</b><br>${g.home ? 'vs' : 'à'} ${g.opp.abbr} · ${dayShort(g.date)}<br>${g.result === 'W' ? 'Victoire' : 'Défaite'} ${g.us}–${g.them}`, L + slot * (i + 0.5));
    }, clear);
  });
}
