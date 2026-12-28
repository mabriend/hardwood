import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server/index.js';
import { createAuth } from '../server/auth.js';
import { cached } from '../server/espn.js';
import * as t from '../server/transform.js';
import { html, statusText, addDays, streak } from '../public/lib.js';

const server = createServer();
let base;
const realFetch = globalThis.fetch;
before(() => new Promise((r) => server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => { globalThis.fetch = realFetch; server.close(); server.closeAllConnections(); });

test('html`` échappe les valeurs mais pas les fragments imbriqués', () => {
  assert.equal(String(html`<b title="${'"x"'}">${'<img>'}${html`<i>ok</i>`}${null}${0}</b>`), '<b title="&quot;x&quot;">&lt;img&gt;<i>ok</i>0</b>');
});

test('libellés de statut', () => {
  const s = (o) => statusText({ timeValid: true, ...o }, '2026-12-27T20:30Z');
  assert.equal(s({ state: 'post', name: 'STATUS_FINAL', period: 5 }), 'Terminé (a.p.)');
  assert.equal(s({ state: 'post', name: 'STATUS_POSTPONED' }), 'Reporté');
  assert.equal(s({ state: 'in', name: 'STATUS_HALFTIME', period: 2 }), 'Mi-temps');
  assert.equal(s({ state: 'in', name: 'STATUS_IN_PROGRESS', period: 6, clock: '1:02' }), 'Prol. 2 · 1:02');
  assert.equal(streak('L3'), 'D3');
});

test('jours consécutifs, y compris changement d’année et d’heure', () => {
  assert.equal(addDays('20261231', 1), '20270101');
  assert.equal(addDays('20270329', -1), '20270328');
});

test('journal de match : score vu du côté du joueur', () => {
  const event = { gameDate: '2026-12-01', homeTeamId: '1', awayTeamId: '2', homeTeamScore: '100', awayTeamScore: '110', gameResult: 'W', team: { id: '2' }, opponent: { id: '1', abbreviation: 'ATL' } };
  const [g] = t.athleteLog({ names: ['points'], events: { 9: event }, seasonTypes: [{ displayName: '2026-27 Regular Season', categories: [{ type: 'event', events: [{ eventId: '9', stats: ['20'] }] }] }] }).games;
  assert.deepEqual([g.us, g.them, g.home, g.type], [110, 100, false, 2]);
});

test('stats d’équipe : séparation équipe / adversaires', () => {
  const j = { categories: [{ name: 'offensive', names: ['avgPoints'] }, { name: 'offensive' }], teams: [{ team: { id: '1' }, categories: [{ name: 'offensive', splitId: '0', values: [110] }, { name: 'offensive', splitId: '900', values: [104] }] }] };
  const { stats } = t.teamStats(j).rows[0];
  assert.deepEqual([stats.avgPoints, stats.oppPoints, stats.diff], [110, 104, 6]);
});

test('cache : requêtes simultanées regroupées, valeur périmée servie en cas de panne', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('{"v":1}'); };
  const get = () => cached('https://test.invalid/a', 0, (j) => j.v);
  assert.deepEqual(await Promise.all([get(), get()]), [1, 1]);
  assert.equal(calls, 1);
  globalThis.fetch = async () => new Response('', { status: 503 });
  assert.equal(await get(), 1);
  globalThis.fetch = realFetch;
});

test('serveur : paramètres invalides, routes inconnues et fichiers hors dossier public', async () => {
  const code = async (p) => (await fetch(base + p)).status;
  assert.equal(await code('/api/scores?date=../x'), 400);
  assert.equal(await code('/api/players?sort=constructor'), 400);
  assert.equal(await code('/api/inconnu'), 404);
  assert.equal(await code('/..%2fpackage.json'), 403);
  assert.equal(await code('/%00'), 400);
  assert.equal(await code('/'), 200);
});

test('mot de passe : accès, session signée et blocage après trop d’échecs', async () => {
  const s = createServer(createAuth('secret-é'));
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${s.address().port}`;
  const login = (password, headers) => fetch(`${url}/login`, { method: 'POST', body: new URLSearchParams({ password }), redirect: 'manual', headers });
  const code = async (p, cookie = '') => (await fetch(url + p, { headers: { cookie } })).status;
  try {
    for (const p of ['/', '/app.js', '/index.html', '/api/inconnu', '/fonts/..%2findex.html']) assert.equal(await code(p), 401, p);
    assert.equal(await code('/style.css'), 200);
    const ok = await login('secret-é', { 'x-forwarded-proto': 'https' });
    assert.equal(ok.status, 303);
    assert.match(ok.headers.get('set-cookie'), /HttpOnly; SameSite=Lax.*; Secure/);
    const cookie = ok.headers.get('set-cookie').split(';')[0];
    assert.equal(await code('/', cookie), 200);
    assert.equal(await code('/api/inconnu', cookie), 404);
    assert.equal(await code('/', cookie.replace(/=\d/, '=9')), 401);
    assert.equal(createAuth('autre').allowed({ headers: { cookie } }), false);
    for (let i = 0; i < 20; i++) assert.equal((await login('faux')).status, 401);
    assert.equal((await login('secret-é')).status, 429);
    assert.equal(await code('/', cookie), 200);
  } finally { s.close(); s.closeAllConnections(); }
});
