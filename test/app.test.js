import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { access, readdir, readFile } from 'node:fs/promises';
import { createServer } from '../server/index.js';
import { handleApi } from '../docs/data/api.js';
import { cached } from '../docs/data/espn.js';
import { gameKey, titleKey } from '../docs/data/highlights.js';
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

test('data routes: invalid parameters and unknown routes are rejected', async () => {
  const status = (route, query) => handleApi(route, new URLSearchParams(query)).then(() => 200, (e) => e.status);
  assert.equal(await status('scores', 'date=../x'), 400);
  assert.equal(await status('players', 'sort=constructor'), 400);
  assert.equal(await status('unknown'), 404);
});

test('local server: only files inside docs are served', async () => {
  const code = async (p) => (await fetch(base + p)).status;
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
  const manifest = await (await fetch(`${base}/manifest.webmanifest`)).json();
  const page = await (await fetch(base)).text();
  const icons = [...manifest.icons.map((i) => [i.src, parseInt(i.sizes, 10)]), [page.match(/apple-touch-icon" href="([^"]+)/)[1], 180]];
  for (const [src, size] of icons) {
    const res = await fetch(new URL(src, base));
    assert.equal(res.status, 200, src);
    const png = Buffer.from(await res.arrayBuffer());
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size], src);
    assert.ok(png.length > 1500, `${src} looks blank`); // a plain 192px square is about 500 bytes
  }
});
