import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { access, readdir, readFile } from 'node:fs/promises';
import { createServer } from '../server/index.js';
import { handleApi } from '../docs/data/api.js';
import { cached } from '../docs/data/espn.js';
import { gameKey, titleKey } from '../docs/data/highlights.js';
import { buildBracket } from '../docs/data/bracket.js';
import { buildFive, clutchShares, slotOf, strength } from '../docs/data/five.js';
import { parseFeed, parsePage } from '../scripts/sources.mjs';
import * as t from '../docs/data/transform.js';
import { html, statusText, addDays, ord, height, spoiler, highlightsLink } from '../docs/lib.js';

const server = createServer();
let base;
const realFetch = globalThis.fetch;
before(() => new Promise((r) => server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => { globalThis.fetch = realFetch; server.close(); server.closeAllConnections(); });

test('html`` escapes values but not nested fragments', () => {
  assert.equal(String(html`<b title="${'"x"'}">${'<img>'}${html`<i>ok</i>`}${null}${0}</b>`), '<b title="&quot;x&quot;">&lt;img&gt;<i>ok</i>0</b>');
});

test('status labels', () => {
  const s = (o) => statusText({ timeValid: true, ...o }, '2026-12-27T20:30Z');
  assert.equal(s({ state: 'post', name: 'STATUS_FINAL', period: 5 }), 'Final/OT');
  assert.equal(s({ state: 'post', name: 'STATUS_POSTPONED' }), 'Postponed');
  assert.equal(s({ state: 'in', name: 'STATUS_HALFTIME', period: 2 }), 'Halftime');
  assert.equal(s({ state: 'in', name: 'STATUS_IN_PROGRESS', period: 6, clock: '1:02' }), '2OT · 1:02');
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 112].map(ord), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '112th']);
  assert.equal(height(80), '6\'8" (2.03 m)');
});

test('consecutive days, across new year and clock changes', () => {
  assert.equal(addDays('20261231', 1), '20270101');
  assert.equal(addDays('20270329', -1), '20270328');
});

test('game log: score from the player side', () => {
  const event = { gameDate: '2026-12-01', homeTeamId: '1', awayTeamId: '2', homeTeamScore: '100', awayTeamScore: '110', gameResult: 'W', team: { id: '2' }, opponent: { id: '1', abbreviation: 'ATL' } };
  const [g] = t.athleteLog({ names: ['points'], events: { 9: event }, seasonTypes: [{ displayName: '2026-27 Regular Season', categories: [{ type: 'event', events: [{ eventId: '9', stats: ['20'] }] }] }] }).games;
  assert.deepEqual([g.us, g.them, g.home, g.type], [110, 100, false, 2]);
});

test('team stats: own and opponent splits', () => {
  const j = { categories: [{ name: 'offensive', names: ['avgPoints'] }, { name: 'offensive' }], teams: [{ team: { id: '1' }, categories: [{ name: 'offensive', splitId: '0', values: [110] }, { name: 'offensive', splitId: '900', values: [104] }] }] };
  const { stats } = t.teamStats(j).rows[0];
  assert.deepEqual([stats.avgPoints, stats.oppPoints, stats.diff], [110, 104, 6]);
});

test('cache: concurrent requests merged, stale value served on failure', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('{"v":1}'); };
  const get = () => cached('https://test.invalid/a', 0, (j) => j.v);
  assert.deepEqual(await Promise.all([get(), get()]), [1, 1]);
  assert.equal(calls, 1);
  globalThis.fetch = async () => new Response('', { status: 503 });
  assert.equal(await get(), 1);
  globalThis.fetch = realFetch;
});

test('MVP race: odds become chances, sorted, with shared ranks', () => {
  const book = (id, value) => ({ athlete: { $ref: `http://x/athletes/${id}?lang=en` }, value });
  const race = t.mvpRace({ items: [{ name: 'NBA - Winner' }, { name: 'NBA - Regular Season MVP', futures: [{ books: [book(2, '+300'), book(1, '-300'), book(3, '+300')] }] }] });
  assert.deepEqual(race.map((r) => [r.id, r.rank, r.chance.toFixed(2)]), [['1', 1, '0.60'], ['2', 2, '0.20'], ['3', 2, '0.20']]);
  assert.deepEqual(t.mvpRace({}), []);
});

test('hidden scores: finished and live games only, revealed one by one', () => {
  assert.equal(spoiler.hidden(1, 'post'), false);
  spoiler.toggle();
  assert.deepEqual(['pre', 'in', 'post'].map((s) => spoiler.hidden(1, s)), [false, true, true]);
  spoiler.reveal('1');
  assert.deepEqual([spoiler.hidden(1, 'post'), spoiler.hidden(2, 'post')], [false, true]);
  spoiler.toggle();
  spoiler.toggle();
  assert.equal(spoiler.hidden(1, 'post'), true); // turning it back on hides everything again
  spoiler.toggle();
  assert.equal(statusText({ state: 'post', name: 'STATUS_FINAL', period: 6 }, '', true), 'Final');
});

test('highlights button: finished games with a known video only, never a link to another site', () => {
  const g = { id: '7', date: '2026-12-28T01:30Z', status: { state: 'post' }, away: { name: 'Minnesota Timberwolves', short: 'Wolves' }, home: { name: 'Golden State Warriors', short: 'Warriors' } };
  const videos = { [gameKey(g)]: 'abcdefghijk' };
  assert.match(String(highlightsLink(g, videos)), /href="#\/game\/7\?watch=1"/);
  assert.ok(!highlightsLink(g, {}));
  assert.ok(!highlightsLink({ ...g, status: { state: 'in' } }, videos));
});

test('videos: titles match games whatever the team order, other videos are ignored', () => {
  const game = { date: '2026-12-28T02:00Z', away: { name: 'Philadelphia 76ers' }, home: { name: 'LA Clippers' } };
  assert.equal(titleKey('Los Angeles Clippers vs Philadelphia 76ers Full Game Highlights - December 27, 2026 | NBA Season'), gameKey(game));
  assert.equal(titleKey('Philadelphia 76ers vs LA Clippers Full Game Highlights – December 27, 2026'), gameKey(game));
  assert.notEqual(titleKey('Los Angeles Clippers vs Philadelphia 76ers Full Game Highlights - December 26, 2026'), gameKey(game));
  assert.equal(titleKey('Stephen Curry 🔥'), null);
});

test('videos: both YouTube sources give the same list', () => {
  const expected = [{ id: 'abcdefghijk', title: 'A & B vs C' }];
  assert.deepEqual(parseFeed('<title>Channel</title><entry><yt:videoId>abcdefghijk</yt:videoId><title>A &amp; B vs C</title></entry>'), expected);
  const page = (item) => `<script>var ytInitialData = ${JSON.stringify({ tabs: [{ items: [item, { other: null }] }] })};</script>`;
  assert.deepEqual(parsePage(page({ lockupViewModel: { contentId: 'abcdefghijk', metadata: { lockupMetadataViewModel: { title: { content: 'A & B vs C' } } } } })), expected);
  assert.deepEqual(parsePage(page({ videoRenderer: { videoId: 'abcdefghijk', title: { runs: [{ text: 'A & B vs C' }] } } })), expected);
  assert.deepEqual([parseFeed('error'), parsePage('error')], [[], []]);
});

const bracketRows = ['East', 'West'].flatMap((conf) => Array.from({ length: 15 }, (_, i) => ({ conf, seed: i + 1, team: { id: `${conf[0]}${i + 1}`, abbr: `${conf[0]}${i + 1}` } })));
const seriesGames = (round, a, b, aWins, bWins, day) => [...Array(aWins).fill(a), ...Array(bWins).fill(b)].map((w, i) => ({
  id: `${round}${a}${b}${i}`, date: `2027-0${day}-${10 + i}`, type: 3, round, state: 'post', home: { id: a, winner: w === a }, away: { id: b, winner: w === b } }));
const names = (m) => m.teams.map((x) => x?.team?.abbr || x?.label || null);

test('bracket: projection from the standings, seeds 7 and 8 left to the play-in', () => {
  const b = buildBracket(bracketRows, [], { playIn: true });
  assert.equal(b.started, false);
  assert.deepEqual(b.west[0].map(names), [['W1', 'Play-in'], ['W4', 'W5'], ['W3', 'W6'], ['W2', 'Play-in']]);
  assert.deepEqual(b.playIn.map((g) => [g.conf, g.title, ...names(g)]).slice(0, 2), [['West', '7th vs 8th', 'W7', 'W8'], ['West', '9th vs 10th', 'W9', 'W10']]);
  assert.deepEqual(names(buildBracket(bracketRows, [], { playIn: false }).west[0][0]), ['W1', 'W8']);
});

test('bracket: winners move on, upsets stay in the right half, undecided opponents are ignored', () => {
  const games = [...seriesGames('RD16', 'E1', 'E8', 1, 4, 4), ...seriesGames('RD16', 'E5', 'E4', 4, 2, 4), ...seriesGames('RD16', 'E2', 'E7', 3, 2, 4),
    { id: 'n', date: '2027-04-30', type: 3, round: 'RD16', state: 'pre', home: { id: 'E7' }, away: { id: 'E2' } },
    { id: 'x', date: '2027-05-09', type: 3, round: 'QTR', state: 'pre', home: { id: '-1' }, away: { id: 'E8' } }];
  let b = buildBracket(bracketRows, games, { playIn: true });
  assert.deepEqual(names(b.east[1][0]), ['E8', 'E5']);
  assert.deepEqual(names(b.east[1][1]), [null, null]);
  assert.deepEqual([b.east[0][3].teams.map((x) => x.wins), b.east[0][3].gameId, b.east[0][0].over], [[3, 2], 'n', true]);
  b = buildBracket(bracketRows, [...games, ...seriesGames('QTR', 'E5', 'E8', 4, 0, 5)], { playIn: true });
  assert.deepEqual([names(b.east[1][0]), names(b.east[2][0]), b.champion], [['E8', 'E5'], ['E5', null], null]);
});

const NAMES = ['MIN', 'PTS', 'FG', '3PT', 'FT', 'REB', 'AST', 'TO', 'STL', 'BLK', 'OREB', 'DREB', 'PF', '+/-'];
const boxLine = (id, pos, pts, min = 30) => ({ player: { id, name: id, pos }, stats: [String(min), String(pts), `${pts / 2}-${pts / 2}`, '0-0', '0-0', '0', '0', '0', '0', '0', '0', '0', '0', '+5'] });
const nightGame = (id, home, away, oppRecord = '10-10', extra = {}) => ({ id, plays: [], winProb: [],
  home: { id: `${id}h`, abbr: 'H', record: '10-10', winner: true, score: 100, box: { names: NAMES, players: home } },
  away: { id: `${id}a`, abbr: 'A', record: oppRecord, winner: false, score: 90, box: { names: NAMES, players: away } }, ...extra });

test('best five: two guards, two forwards, a center, short stints and absentees ignored', () => {
  const home = [boxLine('g1', 'G', 40), boxLine('g2', 'PG', 38), boxLine('g3', 'SG', 36), boxLine('f1', 'F', 20), boxLine('c1', 'C', 10), boxLine('sub', 'F', 30, 14)];
  const { five, next } = buildFive([nightGame('1', home, [boxLine('f2', 'PF', 12), { player: { id: 'dnp' }, dnp: true }])]);
  assert.deepEqual(five.map((l) => [l.player.id, l.slot]), [['g1', 'G'], ['g2', 'G'], ['f1', 'F'], ['c1', 'C'], ['f2', 'F']]); // f2 scored more than c1, but lost
  assert.deepEqual(next.map((l) => l.player.id), ['g3']);
  for (const l of five) assert.ok(Math.abs(Object.values(l.parts).reduce((a, b) => a + b) - l.rating) < 0.06);
  assert.deepEqual([slotOf('SG'), slotOf('C'), slotOf(undefined)], ['G', 'C', 'F']);
  assert.deepEqual(buildFive([]), { five: [], next: [] });
});

test('best five: without a center, the best player left takes the spot', () => {
  const { five } = buildFive([nightGame('1', ['a', 'b', 'c'].map((id, i) => boxLine(id, 'G', 30 - 2 * i)).concat(boxLine('d', 'F', 8), boxLine('e', 'F', 6)), [])]);
  assert.deepEqual(five.map((l) => l.player.id + l.slot), ['aG', 'bG', 'cC', 'dF', 'eF']);
});

test('best five: a strong opponent is worth more, and few games played count little', () => {
  const rate = (record) => buildFive([nightGame('1', [boxLine('x', 'G', 30)], [], record)]).five[0];
  assert.ok(rate('30-5').rating > rate('10-10').rating && rate('10-10').rating > rate('5-30').rating);
  assert.equal(rate('30-5').opp.strong, true);
  assert.ok(strength('1-0') < 0.55);
  assert.equal(strength(undefined), 0.5);
});

test('best five: only late baskets that raise the chance of winning are clutch', () => {
  const plays = [{ q: 1 }, { q: 1, by: 'h', team: '1h' }, { q: 4, by: 'h', team: '1h' }, { q: 4, by: 'a', team: '1a' }, { q: 5, by: 'h', team: '1h' }];
  const c = clutchShares(nightGame('1', [], [], '1-1', { plays, winProb: [[0, 0.5], [1, 0.6], [2, 0.7], [3, 0.4], [4, 0.9]] }));
  assert.deepEqual([...c].map(([k, v]) => [k, Math.round(v * 100)]), [['h', 60], ['a', 30]]);
});

test('data routes: invalid parameters and unknown routes are rejected', async () => {
  const status = (route, query) => handleApi(route, new URLSearchParams(query)).then(() => 200, (e) => e.status);
  assert.equal(await status('scores', 'date=../x'), 400);
  assert.equal(await status('players', 'sort=constructor'), 400);
  assert.equal(await status('unknown'), 404);
});

// Reads the local server without fetch, which made about 1 run in 16 hang on exit with Node 18.
const get = (u) => new Promise((ok, ko) => http.get(u, { agent: false }, (r) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => ok(new Response(Buffer.concat(c), { status: r.statusCode }))); }).on('error', ko));
test('local server: only files inside docs are served', async () => {
  const code = async (p) => (await get(base + p)).status;
  assert.equal(await code('/'), 200);
  assert.equal(await code('/nope.js'), 404);
  assert.equal(await code('/..%2fpackage.json'), 403);
  assert.equal(await code('/%00'), 400);
});

test('every file is referenced relatively and cached offline (GitHub Pages serves a subfolder)', async () => {
  const read = (p) => readFile(new URL(`../docs/${p}`, import.meta.url), 'utf8');
  for (const f of ['index.html', 'style.css', 'manifest.webmanifest', 'sw.js', 'app.js']) {
    assert.doesNotMatch(await read(f), /(?:href="|src="|"src": "|url\(|')\/(?=[a-z])/, f);
  }
  const shell = (await read('sw.js')).match(/'\.\/[^']+'/g).map((x) => x.slice(3, -1));
  for (const f of shell) await access(new URL(`../docs/${f}`, import.meta.url));
  for (const dir of ['', 'views/', 'data/']) {
    for (const f of await readdir(new URL(`../docs/${dir}`, import.meta.url))) {
      if (f.endsWith('.js') && f !== 'sw.js') assert.ok(shell.includes(dir + f), `${dir + f} missing from sw.js`);
    }
  }
});

test('app icons: every referenced PNG exists, has the declared size and is not blank', async () => {
  const manifest = await (await get(`${base}/manifest.webmanifest`)).json();
  const page = await (await get(base)).text();
  const icons = [...manifest.icons.map((i) => [i.src, parseInt(i.sizes, 10)]), [page.match(/apple-touch-icon" href="([^"]+)/)[1], 180]];
  for (const [src, size] of icons) {
    const res = await get(new URL(src, base));
    assert.equal(res.status, 200, src);
    const png = Buffer.from(await res.arrayBuffer());
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size], src);
    assert.ok(png.length > 1500, `${src} looks blank`); // a plain 192px square is about 500 bytes
  }
});
