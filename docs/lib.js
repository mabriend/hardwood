import { handleApi } from './data/api.js';
import { gameKey } from './data/highlights.js';

// --- Templates: every inserted value is escaped, except another html`` fragment ---
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const render = (v) => {
  if (v === null || v === undefined || v === false || v === true) return '';
  if (v instanceof Html) return v.s;
  if (Array.isArray(v)) return v.map(render).join('');
  return String(v).replace(/[&<>"']/g, (c) => ESC[c]);
};
export const html = (parts, ...vals) => new Html(parts.reduce((a, p, i) => a + render(vals[i - 1]) + p));

export async function api(path) {
  const [route, query] = path.split('?');
  return handleApi(route, new URLSearchParams(query));
}

// --- Formats ---
const nf = (d) => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const nfs = [nf(0), nf(1)];
export const n1 = (v) => (v === null || v === undefined ? '–' : nfs[1].format(v));
export const n0 = (v) => (v === null || v === undefined ? '–' : nfs[0].format(v));
export const signed = (v) => (v === null || v === undefined ? '–' : (v > 0 ? '+' : '') + n1(v));
export const winPct = (v) => (v === null || v === undefined ? '–' : v.toFixed(3).replace(/^0/, ''));
export const dash = (s) => (s === null || s === undefined || s === '' ? '–' : String(s));
// Day before month and 24-hour clock.
const df = (o) => { const f = new Intl.DateTimeFormat('en-GB', o); return (d) => f.format(new Date(d)); };
export const time = df({ hour: '2-digit', minute: '2-digit' });
export const weekday = df({ weekday: 'short' });
export const dayShort = df({ weekday: 'short', day: 'numeric', month: 'short' });
export const dayNum = df({ day: 'numeric', month: 'short' });
export const dateTime = df({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const dayLong = df({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const ord = (n) => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${(!teen && { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10]) || 'th'}`;
};

// Height and weight, imperial first, then metric.
export const height = (inches) => (inches ? `${Math.floor(inches / 12)}'${inches % 12}" (${(inches * 0.0254).toFixed(2)} m)` : null);
export const weight = (lbs) => (lbs ? `${lbs} lb (${Math.round(lbs * 0.4536)} kg)` : null);

// "NBA" dates (YYYYMMDD, US day), handled at noon to stay clear of clock changes.
export const ymdToDate = (s) => new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), 12);
export const dateToYmd = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (s, n) => { const d = ymdToDate(s); d.setDate(d.getDate() + n); return dateToYmd(d); };
export const usToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })
  .format(new Date()).replaceAll('-', '');

export const quarter = (p) => (p > 4 ? (p === 5 ? 'OT' : `${p - 4}OT`) : `Q${p}`);
/** With `hide`, nothing that gives away the course of the game (overtime, period). */
export function statusText(s, date, hide = false) {
  if (/POSTPONED/.test(s.name)) return 'Postponed';
  if (/CANCELED/.test(s.name)) return 'Canceled';
  if (/DELAYED|SUSPENDED/.test(s.name)) return 'Delayed';
  if (hide && s.state !== 'pre') return s.state === 'in' ? 'Live' : 'Final';
  if (s.state === 'post') return s.period > 4 ? `Final/${quarter(s.period)}` : 'Final';
  if (s.state === 'in') {
    if (s.name === 'STATUS_HALFTIME') return 'Halftime';
    if (s.name === 'STATUS_END_PERIOD') return `End ${quarter(s.period)}`;
    return [s.period && quarter(s.period), s.clock].filter(Boolean).join(' · ');
  }
  return s.timeValid ? time(date) : 'Time TBD';
}

export const injStatus = (s) => (s === 'Day-To-Day' ? 'Day-to-day' : s);
export const injPart = (p) => (p === 'Personal' ? 'Personal reasons' : p || '');
export const confName = (c) => ({ East: 'Eastern Conference', West: 'Western Conference' }[c] || c);

// --- Images ---
const CDN = 'https://a.espncdn.com/combiner/i?img=/i';
export const logo = (abbr, size = 32) => {
  if (!abbr) return '';
  const a = abbr.toLowerCase();
  const src = (dir) => `${CDN}/teamlogos/nba/${dir}/${a}.png&w=${size * 2}&h=${size * 2}`;
  return html`<span class="logo" style="width:${size}px;height:${size}px"><img class="on-light" loading="lazy" src="${src('500')}" alt="" width="${size}" height="${size}"><img class="on-dark" loading="lazy" src="${src('500-dark')}" alt="" width="${size}" height="${size}"></span>`;
};
export const face = (p, size = 40) => html`<span class="face" style="width:${size}px;height:${size}px" data-i="${(p.name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('')}">${
  p.id && html`<img loading="lazy" alt="" src="${CDN}/headshots/nba/players/full/${p.id}.png&w=${size * 3}&h=${Math.round(size * 2.18)}">`}</span>`;

export const teamLink = (t, cls = '') => html`<a class="${cls}" href="#/team/${t.id}">${t.short || t.name || t.abbr}</a>`;
export const playerLink = (p, label) => (p.id ? html`<a href="#/player/${p.id}">${label || p.name}</a>` : html`${label || p.name}`);

// --- Favorites (per device) ---
export const favs = {
  all() { try { return new Set(JSON.parse(localStorage.getItem('favs')) || []); } catch { return new Set(); } },
  toggle(id) {
    const s = this.all();
    if (!s.delete(id)) s.add(id);
    try { localStorage.setItem('favs', JSON.stringify([...s])); } catch { /* storage unavailable */ }
    return s.has(id);
  },
};
export const favBtn = (t, on) => html`<button class="fav" data-fav="${t.id}" aria-pressed="${on ? 'true' : 'false'}" aria-label="Follow ${t.name}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/></svg></button>`;

// --- Hidden scores (per device); revealed games are only remembered until the app is closed ---
const revealed = new Set();
let hideScores = false;
try { hideScores = localStorage.getItem('hideScores') === '1'; } catch { /* storage unavailable */ }
export const spoiler = {
  on: () => hideScores,
  toggle() {
    hideScores = !hideScores;
    revealed.clear();
    try { localStorage.setItem('hideScores', hideScores ? '1' : '0'); } catch { /* storage unavailable */ }
    return hideScores;
  },
  reveal: (id) => revealed.add(String(id)),
  hidden: (id, state) => hideScores && state !== 'pre' && !revealed.has(String(id)),
};
export const revealBtn = (id, label) => html`<button class="reveal" data-reveal="${id}">${label}</button>`;

// --- Video highlights: only games whose video can be played inside the app get a button ---
const PLAY = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.500l12 7.500-12 7.500z" fill="currentColor"/></svg>`;
export const highlightsLink = (g, videos) => g.status.state === 'post' && videos[gameKey(g)]
  && html`<a class="reveal" href="#/game/${g.id}?watch=1">${PLAY}Highlights<span class="sr"> ${g.away.short} – ${g.home.short}</span></a>`;
// No thumbnail and nothing loaded from YouTube before the tap: the poster can never give the result away.
export const videoPanel = (g, id) => html`<section class="video" id="video"><button class="poster" data-video="${id}">
  <span>${logo(g.away.abbr, 64)}<i>${PLAY}</i>${logo(g.home.abbr, 64)}</span><b>Watch the highlights</b></button></section>`;
export function playVideo(root, title) {
  const poster = root.querySelector('[data-video]');
  if (!poster) return;
  const f = document.createElement('iframe');
  f.title = title;
  f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
  f.allowFullscreen = true;
  f.referrerPolicy = 'strict-origin-when-cross-origin'; // YouTube refuses to play without a referrer
  f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(poster.dataset.video)}?autoplay=1&rel=0&playsinline=1`;
  poster.replaceWith(f);
}

// --- Shared elements ---
export const seg = (label, items) => html`<nav class="seg" aria-label="${label}">${items.map(([href, text, on]) =>
  html`<a href="${href}" ${on ? html`aria-current="true"` : ''}>${text}</a>`)}</nav>`;
export const empty = (msg) => html`<p class="empty">${msg}</p>`;
export const link = (path, params) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  return `#/${path}${q.size || [...q].length ? `?${q}` : ''}`;
};
export const sectionTabs = (current, season) => seg('Section', [['standings', 'Standings'], ['bracket', 'Bracket']].map(([k, l]) => [link(k, { season }), l, k === current]));
export const seasonSelect = (seasons, current) => html`<label class="field"><span>Season</span><select data-param="season">${seasons.map((s) =>
  html`<option value="${s.year}" ${Number(current) === s.year ? html`selected` : ''}>${s.label}</option>`)}</select></label>`;
