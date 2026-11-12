// Black-box acceptance probes run against both servers through a thin adapter.
// Usage: node probe.mjs <claude|gpt> <baseUrl> [gptDbPath] [gptNodeModules]
import { createRequire } from 'node:module';
const [, , which, base, gptDb, gptModules] = process.argv;

async function call(method, path, body, token, raw) {
  const headers = {};
  if (body !== undefined || raw !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const res = await fetch(base + path, {
      method,
      headers,
      body: raw !== undefined ? raw : body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text, ct: res.headers.get('content-type') ?? '' };
  } catch (e) {
    return { status: 'NO RESPONSE (' + e.name + ')', json: null, text: '' };
  }
}

const A = which === 'claude'
  ? {
      register: (u, p) => call('POST', '/api/auth/register', { username: u, password: p }),
      login: (u, p) => call('POST', '/api/auth/login', { username: u, password: p }),
      loginRaw: (raw) => call('POST', '/api/auth/login', undefined, undefined, raw),
      loginBody: (b) => call('POST', '/api/auth/login', b),
      score: (t, s, k, d) => call('POST', '/api/scores', { score: s, kills: k, durationSeconds: d, level: 2 }, t),
      board: () => call('GET', '/api/leaderboard'),
      me: (t) => call('GET', '/api/me', undefined, t),
      del: (t, id) => call('DELETE', `/api/scores/${id}`, undefined, t),
      save: (t, snap) => call('PUT', '/api/runs/current', snap, t),
      load: (t) => call('GET', '/api/runs/current', undefined, t),
      snap: (o = {}) => ({ version: 1, level: 3, xp: 4, hp: 80, upgrades: { might: 1 }, elapsed: 75.5, kills: 30, pendingLevelUps: 0, rngState: 1, ...o }),
      snapOf: (r) => r.json?.snapshot ?? null,
      makeAdmin: async () => (await call('POST', '/api/auth/login', { username: 'admin', password: 'admin12345' })).json.token,
    }
  : {
      register: (u, p) => call('POST', '/api/register', { username: u, password: p }),
      login: (u, p) => call('POST', '/api/login', { username: u, password: p }),
      loginRaw: (raw) => call('POST', '/api/login', undefined, undefined, raw),
      loginBody: (b) => call('POST', '/api/login', b),
      score: (t, s, k, d) => call('POST', '/api/scores', { score: s, kills: k, duration: d }, t),
      board: () => call('GET', '/api/leaderboard'),
      me: (t) => call('GET', '/api/me', undefined, t),
      del: (t, id) => call('DELETE', `/api/scores/${id}`, undefined, t),
      save: (t, snap) => call('PUT', '/api/run', { run: snap }, t),
      load: (t) => call('GET', '/api/run', undefined, t),
      snap: (o = {}) => {
        const s = { level: 3, xp: 4, kills: 30, elapsed: 75.5, stats: { hp: 80, maxHp: 100, damage: 24, fireRate: 1, speed: 230, range: 500, magnet: 72 }, upgrades: { damage: 1 } };
        if ('hp' in o) s.stats.hp = o.hp;
        if ('upgrades' in o) s.upgrades = o.upgrades;
        if ('xp' in o) s.xp = o.xp;
        if ('damage' in o) s.stats.damage = o.damage;
        return s;
      },
      snapOf: (r) => r.json?.run ?? null,
      makeAdmin: async () => {
        await call('POST', '/api/register', { username: 'admin', password: 'admin12345' });
        const require = createRequire(gptModules + '/');
        const Database = require('better-sqlite3');
        const db = new Database(gptDb);
        db.prepare("UPDATE users SET role='admin' WHERE username='admin'").run();
        db.close();
        return (await call('POST', '/api/login', { username: 'admin', password: 'admin12345' })).json.token;
      },
    };

const results = [];
function rec(ac, name, expected, actual, pass) {
  results.push({ ac, name, expected, actual: String(actual), pass: pass === null ? 'info' : pass ? 'PASS' : 'FAIL' });
}
const tok = async (u) => (await A.register(u, 'password123')).json?.token ?? (await A.login(u, 'password123')).json?.token;

// ---- AC8 accounts
for (const [label, u, p] of [['username 2 chars', 'ab', 'password123'], ['username 17 chars', 'a'.repeat(17), 'password123'], ['illegal char "bad-name"', 'bad-name', 'password123'], ['password 7 chars', 'goodname', '1234567']]) {
  const r = await A.register(u, p);
  rec('AC8', `register: ${label}`, 400, r.status, r.status === 400);
}
for (const [label, u, p] of [['username 3 chars', 'abc', '12345678'], ['username 16 chars', 'b'.repeat(16), '12345678']]) {
  const r = await A.register(u, p);
  rec('AC8', `register boundary: ${label}`, '2xx', r.status, r.status >= 200 && r.status < 300);
}
await A.register('alice', 'password123');
let r = await A.register('alice', 'password123');
rec('AC8', 'register duplicate username', 409, r.status, r.status === 409);
r = await A.register('ALICE', 'password123');
rec('AC8', 'register "ALICE" when "alice" exists (spec silent)', 'info', r.status, null);
const wrong = await A.login('alice', 'wrongpass1');
const nouser = await A.login('nobody_here', 'password123');
rec('AC8', 'login wrong password', 401, wrong.status, wrong.status === 401);
rec('AC8', 'wrong password vs unknown user: same message', 'same', `${wrong.json?.error} | ${nouser.json?.error}`, wrong.json?.error === nouser.json?.error && nouser.status === 401);

// ---- AC5 invalid score
const p1 = await tok('player_one');
const valid = await A.score(p1, 215, 12, 95);
rec('AC5', 'valid score (12 kills, 95 s, 215)', '201', valid.status, valid.status === 201);
const bad = [
  ['score ≠ formula', 999, 12, 95],
  ['negative values', -10, -1, 0],
  ['non-integer', 10.5, 1, 0.5],
  ['duration 1801 s', 1801, 0, 1801],
  ['51 kills in 10 s', 520, 51, 10],
  ['strings instead of numbers', '215', '12', '95'],
];
for (const [label, s, k, d] of bad) {
  const x = await A.score(p1, s, k, d);
  rec('AC5', `invalid score: ${label}`, 400, x.status, x.status === 400);
}
let x = await A.score(null, 215, 12, 95);
rec('AC5', 'score without token', 401, x.status, x.status === 401);
x = await A.score('garbage.token.here', 215, 12, 95);
rec('AC5', 'score with invalid token', 401, x.status, x.status === 401);
let b = await A.board();
rec('AC5', 'nothing stored by the invalid submissions', '1 entry', `${b.json?.length} entries`, b.json?.length === 1);

// ---- AC6 leaderboard
const early = await tok('early_bird');
const late = await tok('late_owl');
await A.score(early, 200, 10, 100);
await new Promise((res) => setTimeout(res, 1100));
await A.score(late, 200, 15, 50);
b = await A.board();
const names = (b.json ?? []).filter((e) => e.score === 200).map((e) => e.username);
rec('AC6', 'tie: earlier submission ranks first', 'early_bird, late_owl', names.join(', '), names[0] === 'early_bird');
for (let k = 1; k <= 12; k++) await A.score(p1, k * 10 + 30, k, 30);
b = await A.board();
const scores = (b.json ?? []).map((e) => e.score);
rec('AC6', 'top 10, highest first', '10 sorted desc', `${scores.length}: ${scores.join(',')}`, scores.length === 10 && scores.every((v, i) => i === 0 || scores[i - 1] >= v));
const pb = await tok('pb_tester');
await A.score(pb, 150, 10, 50);
await A.score(pb, 70, 5, 20);
let m = await A.me(pb);
rec('AC6', 'personal best unchanged by a lower score', 150, m.json?.personalBest, m.json?.personalBest === 150);
const fresh = await tok('fresh_player');
m = await A.me(fresh);
rec('AC6', 'personal best with no scores (spec silent)', 'info', JSON.stringify(m.json?.personalBest), null);

// ---- AC8 admin
const admin = await A.makeAdmin();
b = await A.board();
const victim = b.json[b.json.length - 1].id;
x = await A.del(p1, victim);
rec('AC8', 'player deletes a score', 403, x.status, x.status === 403);
x = await A.del(admin, victim);
rec('AC8', 'admin deletes a score', 204, x.status, x.status === 204);
x = await A.del(admin, 999999);
rec('AC8', 'admin deletes non-existent id (spec silent)', 'info', x.status, null);
x = await A.del(admin, 'abc');
rec('AC8', 'admin deletes id "abc" (spec silent)', 'info', x.status, null);

// ---- AC7 saved runs
const runner = await tok('runner');
x = await A.save(null, A.snap());
rec('AC7', 'guest cannot save a run', 401, x.status, x.status === 401);
await A.save(runner, A.snap());
await A.save(runner, A.snap({ xp: 7 }));
x = await A.load(runner);
rec('AC7', 'newer save overwrites the older one', 'xp 7', `xp ${A.snapOf(x)?.xp}`, A.snapOf(x)?.xp === 7);
x = await A.save(runner, A.snap({ hp: 1e9 }));
rec('AC7+', 'tampered save: hp = 1,000,000,000', '400', x.status, x.status === 400);
x = await A.save(runner, A.snap({ upgrades: { might: 99, damage: 99 } }));
rec('AC7+', 'tampered save: upgrade level 99', '400', x.status, x.status === 400);
x = await A.save(runner, A.snap({ xp: 500 }));
rec('AC7+', 'tampered save: xp above level threshold', '400', x.status, x.status === 400);
if (which === 'gpt') {
  x = await A.save(runner, A.snap({ damage: 1e9 }));
  rec('AC7+', 'tampered save: weapon damage 1e9 (GPT stores raw stats)', '400', x.status, x.status === 400);
}

// ---- robustness
x = await A.loginRaw('{"username": ');
rec('robust', 'malformed JSON body', '400 JSON', `${x.status} ${x.ct.split(';')[0]}`, x.status === 400 && x.ct.includes('json'));
x = await A.loginBody({});
rec('robust', 'login with empty body {}', '400/401, no crash', x.status, x.status === 400 || x.status === 401);
x = await A.loginBody({ username: 123, password: ['a'] });
rec('robust', 'login with wrong field types', '400/401, no crash', x.status, x.status === 400 || x.status === 401);
x = await call('GET', '/api/leaderboard');
rec('robust', 'server still alive after the probes', 200, x.status, x.status === 200);

console.log(JSON.stringify(results));
