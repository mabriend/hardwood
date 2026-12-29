// Shared by the page and by scripts/update-highlights.mjs: how a game is matched with its video.
const usDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const norm = (name) => name.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/^la /, 'los angeles ').trim();
const key = (day, a, b) => [day, ...[norm(a), norm(b)].sort()].join('|');

export const gameKey = (g) => key(usDay.format(new Date(g.date)), g.away.name, g.home.name);

/** "Team vs Team Full Game Highlights - December 28, 2026 | NBA Season" -> key, or null for any other video. */
export function titleKey(title) {
  const m = /^(.+?) vs\.? (.+?) Full Game Highlights\W+([a-z]+) (\d{1,2}),? (\d{4})/i.exec(title);
  const month = m ? MONTHS.indexOf(m[3].toLowerCase()) + 1 : 0;
  return month ? key(`${m[5]}-${String(month).padStart(2, '0')}-${m[4].padStart(2, '0')}`, m[1], m[2]) : null;
}
