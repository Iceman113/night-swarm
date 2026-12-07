/**
 * Extra API edge cases. Each describe block names the acceptance criterion it extends.
 */
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createAdmin,
  createTestEnv,
  registerPlayer,
  scoreBody,
  submitScore,
  type TestEnv,
} from './helpers';

let env: TestEnv;
beforeEach(() => {
  env = createTestEnv();
});

const register = (username: unknown, password: unknown) =>
  request(env.app).post('/api/auth/register').send({ username, password });
const login = (username: unknown, password: unknown) =>
  request(env.app).post('/api/auth/login').send({ username, password });
const board = async () => (await request(env.app).get('/api/leaderboard')).body as { username: string; score: number; id: number }[];

describe('AC8 edge cases – registration input', () => {
  it.each([
    ['accented letters ("László")', 'László'],
    ['leading space', ' alice'],
    ['trailing space', 'alice '],
    ['empty string', ''],
    ['number instead of text', 12345],
    ['SQL-looking text', "a'; DROP TABLE users;--"],
  ])('rejects username with %s → 400', async (_label, username) => {
    expect((await register(username, 'password123')).status).toBe(400);
  });

  it('a password of exactly 72 bytes is accepted', async () => {
    expect((await register('bytes72', 'a'.repeat(72))).status).toBe(201);
  });

  it('a password of 73 bytes is rejected (bcrypt would ignore the extra bytes)', async () => {
    const res = await register('bytes73', 'a'.repeat(73));
    expect(res.status).toBe(400);
    expect(res.body.details.join(' ')).toMatch(/at most 72 bytes/);
  });

  it('accented characters count as 2 bytes: 37 × "á" = 74 bytes → rejected', async () => {
    expect((await register('accents', 'á'.repeat(37))).status).toBe(400);
  });

  it('a password made of spaces is still a password (8 spaces is accepted)', async () => {
    expect((await register('spacey', ' '.repeat(8))).status).toBe(201);
  });

  it('the SQL-looking username did not break the database', async () => {
    await register("a'; DROP TABLE users;--", 'password123');
    expect((await register('still_works', 'password123')).status).toBe(201);
  });
});

describe('AC8 edge cases – login', () => {
  beforeEach(async () => {
    await registerPlayer(env, 'alice', 'password123');
  });

  it('username is case-insensitive at login, like at registration', async () => {
    expect((await login('ALICE', 'password123')).status).toBe(200);
  });

  it('password is case-sensitive', async () => {
    expect((await login('alice', 'PASSWORD123')).status).toBe(401);
  });

  it('a trailing space in the password is not ignored', async () => {
    expect((await login('alice', 'password123 ')).status).toBe(401);
  });

  it('the correct password plus extra text beyond 72 bytes does not log in', async () => {
    await registerPlayer(env, 'longpw', 'p'.repeat(72));
    expect((await login('longpw', 'p'.repeat(72) + 'anything')).status).toBe(401);
    expect((await login('longpw', 'p'.repeat(72))).status).toBe(200);
  });
});

describe('AC5/AC8 edge cases – tokens', () => {
  it('lowercase "bearer" scheme is accepted (scheme names are case-insensitive)', async () => {
    const { token } = await registerPlayer(env);
    const res = await request(env.app).get('/api/me').set('Authorization', `bearer ${token}`);
    expect(res.status).toBe(200);
  });

  it('an expired token → 401', async () => {
    const { user } = await registerPlayer(env);
    const expired = jwt.sign({ sub: String(user.id), role: 'player' }, 'test-secret', { expiresIn: -10 });
    expect((await submitScore(env, expired, scoreBody(1, 10))).status).toBe(401);
  });

  it('a token of a deleted user → 401', async () => {
    const { token, user } = await registerPlayer(env);
    env.ctx.db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    expect((await request(env.app).get('/api/me').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });

  it('a validly signed token that claims "admin" for a player still gets 403 (role comes from the database)', async () => {
    const player = await registerPlayer(env);
    const created = await submitScore(env, player.token, scoreBody(2, 20));
    const forged = jwt.sign({ sub: String(player.user.id), role: 'admin' }, 'test-secret');
    const res = await request(env.app).delete(`/api/scores/${created.body.id}`).set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(403);
    expect(await board()).toHaveLength(1);
  });

  it('"Bearer" with no token → 401', async () => {
    expect((await request(env.app).get('/api/me').set('Authorization', 'Bearer')).status).toBe(401);
  });
});

describe('AC4/AC5 edge cases – submitting scores', () => {
  it('a userId in the body is ignored: the score belongs to the token owner', async () => {
    const victim = await registerPlayer(env, 'victim');
    const cheater = await registerPlayer(env, 'cheater');
    await submitScore(env, cheater.token, { ...scoreBody(3, 30), userId: victim.user.id, user_id: victim.user.id });
    expect((await board())[0].username).toBe('cheater');
  });

  it('a JSON null body → 400', async () => {
    const { token } = await registerPlayer(env);
    const res = await request(env.app)
      .post('/api/scores')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send('null');
    expect(res.status).toBe(400);
  });

  it('a body over the 32 kB limit → 413 with a JSON error', async () => {
    const { token } = await registerPlayer(env);
    const res = await submitScore(env, token, { ...scoreBody(1, 10), padding: 'x'.repeat(40_000) });
    expect(res.status).toBe(413);
    expect(res.body.error).toEqual(expect.any(String));
  });

  it('an unknown API route → 404 JSON, not the React page', async () => {
    const res = await request(env.app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Not found' });
  });
});

describe('AC6 edge cases – leaderboard', () => {
  it('exactly 10 scores → all 10 are listed', async () => {
    const { token } = await registerPlayer(env);
    for (let k = 1; k <= 10; k++) await submitScore(env, token, scoreBody(k, 30));
    expect(await board()).toHaveLength(10);
  });

  it('an 11th score that ties the 10th place but came later is left out', async () => {
    const { token } = await registerPlayer(env);
    for (let k = 1; k <= 10; k++) {
      await submitScore(env, token, scoreBody(k, 30));
      env.tick();
    }
    const tenth = Math.min(...(await board()).map((e) => e.score)); // 40
    const late = await submitScore(env, token, scoreBody(1, 30)); // also 40
    expect(late.body.score).toBe(tenth);
    expect(late.body.rank).toBeNull();
    expect((await board()).map((e) => e.id)).not.toContain(late.body.id);
  });

  it('a three-way tie is ordered by submission time', async () => {
    for (const name of ['first_in', 'second_in', 'third_in']) {
      const { token } = await registerPlayer(env, name);
      await submitScore(env, token, scoreBody(10, 100));
      env.tick(1000);
    }
    expect((await board()).map((e) => e.username)).toEqual(['first_in', 'second_in', 'third_in']);
  });

  it('the same player can hold several places (the board lists runs, not players)', async () => {
    const { token } = await registerPlayer(env, 'repeat');
    await submitScore(env, token, scoreBody(5, 50));
    await submitScore(env, token, scoreBody(6, 50));
    expect((await board()).map((e) => e.username)).toEqual(['repeat', 'repeat']);
  });

  it('when the admin deletes a personal best, the next best becomes the personal best', async () => {
    const player = await registerPlayer(env);
    const best = await submitScore(env, player.token, scoreBody(20, 50)); // 250
    await submitScore(env, player.token, scoreBody(5, 50)); // 100
    const admin = await createAdmin(env);
    await request(env.app).delete(`/api/scores/${best.body.id}`).set('Authorization', `Bearer ${admin.token}`);
    const me = await request(env.app).get('/api/me').set('Authorization', `Bearer ${player.token}`);
    expect(me.body.personalBest).toBe(100);
  });

  it('deleting a player\'s only score sets the personal best back to null', async () => {
    const player = await registerPlayer(env);
    const only = await submitScore(env, player.token, scoreBody(2, 20));
    const admin = await createAdmin(env);
    await request(env.app).delete(`/api/scores/${only.body.id}`).set('Authorization', `Bearer ${admin.token}`);
    const me = await request(env.app).get('/api/me').set('Authorization', `Bearer ${player.token}`);
    expect(me.body.personalBest).toBeNull();
  });
});

describe('AC8 edge cases – admin delete', () => {
  it('deleting the same score twice: 204 then 404', async () => {
    const player = await registerPlayer(env);
    const created = await submitScore(env, player.token, scoreBody(2, 20));
    const admin = await createAdmin(env);
    const del = () =>
      request(env.app).delete(`/api/scores/${created.body.id}`).set('Authorization', `Bearer ${admin.token}`);
    expect((await del()).status).toBe(204);
    expect((await del()).status).toBe(404);
  });

  it('a player cannot delete even their own score → 403', async () => {
    const player = await registerPlayer(env);
    const created = await submitScore(env, player.token, scoreBody(2, 20));
    const res = await request(env.app)
      .delete(`/api/scores/${created.body.id}`)
      .set('Authorization', `Bearer ${player.token}`);
    expect(res.status).toBe(403);
  });

  it.each([['0'], ['-1'], ['1.5'], ['1e2'], ['0x10'], [' 7']])('admin: id "%s" → 400', async (id) => {
    const admin = await createAdmin(env);
    const res = await request(env.app)
      .delete(`/api/scores/${encodeURIComponent(id)}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(400);
  });
});
