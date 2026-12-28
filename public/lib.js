// --- Gabarits : toute valeur insérée est échappée, sauf un autre fragment html`` ---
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
  let res;
  try {
    res = await fetch(`/api/${path}`);
  } catch {
    throw new Error('Connexion impossible. Vérifiez votre réseau.');
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) location.reload(); // session expirée : le serveur affichera la connexion
  if (!res.ok) throw Object.assign(new Error(body.error || `Erreur ${res.status}`), { status: res.status });
  return body;
}

// --- Formats ---
const nf = (d) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const nfs = [nf(0), nf(1)];
export const n1 = (v) => (v === null || v === undefined ? '–' : nfs[1].format(v));
export const n0 = (v) => (v === null || v === undefined ? '–' : nfs[0].format(v));
export const signed = (v) => (v === null || v === undefined ? '–' : (v > 0 ? '+' : '') + n1(v));
export const comma = (s) => (s === null || s === undefined || s === '' ? '–' : String(s).replace(/(\d)\.(\d)/g, '$1,$2'));
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const df = (o) => { const f = new Intl.DateTimeFormat('fr-FR', o); return (d) => f.format(new Date(d)); };
export const time = df({ hour: '2-digit', minute: '2-digit' });
export const dayShort = df({ weekday: 'short', day: 'numeric', month: 'short' });
export const dayNum = df({ day: 'numeric', month: 'short' });
export const dateTime = df({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const dayLong = (d) => cap(df({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })(d));
export const ord = (n) => `${n}${n === 1 ? 'er' : 'e'}`;
export const streak = (s) => (s || '–').replace('W', 'V').replace('L', 'D');

// Dates « NBA » (AAAAMMJJ, jour américain), manipulées à midi pour éviter les changements d'heure.
export const ymdToDate = (s) => new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), 12);
export const dateToYmd = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (s, n) => { const d = ymdToDate(s); d.setDate(d.getDate() + n); return dateToYmd(d); };
export const usToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })
  .format(new Date()).replaceAll('-', '');

export const quarter = (p) => (p > 4 ? (p === 5 ? 'Prol.' : `Prol. ${p - 4}`) : `QT${p}`);
export function statusText(s, date) {
  if (/POSTPONED/.test(s.name)) return 'Reporté';
  if (/CANCELED/.test(s.name)) return 'Annulé';
  if (/DELAYED|SUSPENDED/.test(s.name)) return 'Interrompu';
  if (s.state === 'post') return s.period > 4 ? 'Terminé (a.p.)' : 'Terminé';
  if (s.state === 'in') {
    if (s.name === 'STATUS_HALFTIME') return 'Mi-temps';
    if (s.name === 'STATUS_END_PERIOD') return `Fin ${quarter(s.period)}`;
    return [s.period && quarter(s.period), s.clock].filter(Boolean).join(' · ');
  }
  return s.timeValid ? time(date) : 'Heure à confirmer';
}

const STATUS = { Out: 'Absent', 'Day-To-Day': 'Incertain', Questionable: 'Incertain', Doubtful: 'Peu probable', Probable: 'Probable', Suspension: 'Suspendu', Active: 'Actif' };
export const injStatus = (s) => STATUS[s] || s;
const PARTS = { Personal: 'Raison personnelle', Achilles: "Tendon d'Achille", Foot: 'Pied', Calf: 'Mollet', Ankle: 'Cheville', Toe: 'Orteil', Knee: 'Genou',
  Hamstring: 'Ischio-jambiers', Concussion: 'Commotion', Groin: 'Aine', Back: 'Dos', Finger: 'Doigt', Illness: 'Maladie', Thumb: 'Pouce', Rest: 'Repos',
  Heel: 'Talon', Shoulder: 'Épaule', Hip: 'Hanche', Quadriceps: 'Quadriceps', Abdomen: 'Abdomen', Wrist: 'Poignet', Leg: 'Jambe', Pectoral: 'Pectoral',
  'Lower Leg': 'Bas de jambe', Head: 'Tête', Elbow: 'Coude', Hand: 'Main', Neck: 'Cou', Rib: 'Côte', Ribs: 'Côtes', Eye: 'Œil', Nose: 'Nez', Thigh: 'Cuisse' };
export const injPart = (p) => PARTS[p] || p || '';
const DIVISIONS = { Atlantic: 'Atlantique', Central: 'Centrale', Southeast: 'Sud-Est', Northwest: 'Nord-Ouest', Pacific: 'Pacifique', Southwest: 'Sud-Ouest', Midwest: 'Midwest' };
export const division = (d) => DIVISIONS[d] || d;
export const confName = (c) => ({ East: 'Conférence Est', West: 'Conférence Ouest' }[c] || c);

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

export const teamLink = (t, cls = '') => html`<a class="${cls}" href="#/equipe/${t.id}">${t.short || t.name || t.abbr}</a>`;
export const playerLink = (p, label) => (p.id ? html`<a href="#/joueur/${p.id}">${label || p.name}</a>` : html`${label || p.name}`);

// --- Favoris (propres à l'appareil) ---
export const favs = {
  all() { try { return new Set(JSON.parse(localStorage.getItem('favs')) || []); } catch { return new Set(); } },
  toggle(id) {
    const s = this.all();
    if (!s.delete(id)) s.add(id);
    try { localStorage.setItem('favs', JSON.stringify([...s])); } catch { /* stockage indisponible */ }
    return s.has(id);
  },
};
export const favBtn = (t, on) => html`<button class="fav" data-fav="${t.id}" aria-pressed="${on ? 'true' : 'false'}" aria-label="Suivre : ${t.name}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/></svg></button>`;

// --- Éléments communs ---
export const seg = (label, items) => html`<nav class="seg" aria-label="${label}">${items.map(([href, text, on]) =>
  html`<a href="${href}" ${on ? html`aria-current="true"` : ''}>${text}</a>`)}</nav>`;
export const empty = (msg) => html`<p class="empty">${msg}</p>`;
export const link = (path, params) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  return `#/${path}${q.size || [...q].length ? `?${q}` : ''}`;
};
export const seasonSelect = (seasons, current) => html`<label class="field"><span>Saison</span><select data-param="saison">${seasons.map((s) =>
  html`<option value="${s.year}" ${Number(current) === s.year ? html`selected` : ''}>${s.label}</option>`)}</select></label>`;
