import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createAdmin,
  createTestEnv,
  registerPlayer,
  scoreBody,
  submitScore,
  validSnapshot,
  type TestEnv,
} from './helpers';

describe('AC4/AC5 – submitting scores', () => {
  let env: TestEnv;
  let token: string;
  beforeEach(async () => {
    env = createTestEnv();
    token = (await registerPlayer(env)).token;
  });

  it('normal: a valid score is stored and appears on the leaderboard', async () => {
    const res = await submitScore(env, token, scoreBody(12, 95, 4));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ score: 215, personalBest: 215, isNewPersonalBest: true, rank: 1 });

    const board = await request(env.app).get('/api/leaderboard');
    expect(board.body).toHaveLength(1);
    expect(board.body[0]).toMatchObject({ username: 'player1', score: 215, kills: 12, durationSeconds: 95, level: 4 });
  });

  it.each([
    ['score that does not match the formula', { score: 999, kills: 12, durationSeconds: 95, level: 4 }],
    ['negative value', { score: -10, kills: -1, durationSeconds: 0, level: 1 }],
    ['non-integer value', { score: 10.5, kills: 1, durationSeconds: 0.5, level: 1 }],
    ['duration over 1800 s', scoreBody(0, 1801)],
    ['more than 5 kills per second', scoreBody(51, 10)],
    ['empty body', {}],
  ])('invalid: %s → 400 and nothing is stored', async (_label, body) => {
    const res = await submitScore(env, token, body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid score');
    const board = await request(env.app).get('/api/leaderboard');
    expect(board.body).toEqual([]);
  });

  it('invalid: no token → 401 and nothing is stored', async () => {
    const res = await request(env.app).post('/api/scores').send(scoreBody(1, 10));
    expect(res.status).toBe(401);
    expect((await request(env.app).get('/api/leaderboard')).body).toEqual([]);
  });

  it('invalid: garbage token → 401', async () => {
    const res = await submitScore(env, 'not-a-jwt', scoreBody(1, 10));
    expect(res.status).toBe(401);
  });

  it('AC7: submitting a score deletes the saved run', async () => {
    await request(env.app).put('/api/runs/current').set('Authorization', `Bearer ${token}`).send(validSnapshot);
    await submitScore(env, token, scoreBody(5, 60));
    const saved = await request(env.app).get('/api/runs/current').set('Authorization', `Bearer ${token}`);
    expect(saved.status).toBe(404);
  });
});

describe('AC6 – leaderboard and personal best', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = createTestEnv();
  });

  it('edge: empty leaderboard returns an empty list', async () => {
    const res = await request(env.app).get('/api/leaderboard');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('normal: returns at most 10 entries, highest score first', async () => {
    const { token } = await registerPlayer(env);
    for (let kills = 1; kills <= 12; kills++) {
      await submitScore(env, token, scoreBody(kills, 30));
      env.tick();
    }
    const res = await request(env.app).get('/api/leaderboard');
    expect(res.body).toHaveLength(10);
    const scores = res.body.map((e: { score: number }) => e.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(scores[0]).toBe(150);
    expect(res.body.map((e: { rank: number }) => e.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('edge: equal scores → the earlier submission ranks higher', async () => {
    // Register in the opposite order so that user id cannot explain the result.
    const late = await registerPlayer(env, 'late_owl');
    const early = await registerPlayer(env, 'early_bird');
    await submitScore(env, early.token, scoreBody(10, 100)); // 200, submitted first
    env.tick(5000);
    const second = await submitScore(env, late.token, scoreBody(15, 50)); // 200, submitted 5 s later
    expect(second.status).toBe(201);
    const res = await request(env.app).get('/api/leaderboard');
    expect(res.body.map((e: { username: string }) => e.username)).toEqual(['early_bird', 'late_owl']);
  });

  it('edge: a lower or equal score does not change the personal best', async () => {
    const { token } = await registerPlayer(env);
    await submitScore(env, token, scoreBody(10, 50)); // 150
    const lower = await submitScore(env, token, scoreBody(5, 20)); // 70
    const equal = await submitScore(env, token, scoreBody(10, 50)); // 150
    expect(lower.body).toMatchObject({ personalBest: 150, isNewPersonalBest: false });
    expect(equal.body).toMatchObject({ personalBest: 150, isNewPersonalBest: false });

    const higher = await submitScore(env, token, scoreBody(20, 10)); // 210
    expect(higher.body).toMatchObject({ personalBest: 210, isNewPersonalBest: true });

    const me = await request(env.app).get('/api/me').set('Authorization', `Bearer ${token}`);
    expect(me.body.personalBest).toBe(210);
  });

  it('a score outside the top 10 is stored but gets rank null', async () => {
    const { token } = await registerPlayer(env);
    for (let i = 0; i < 10; i++) await submitScore(env, token, scoreBody(50, 100));
    const res = await submitScore(env, token, scoreBody(1, 1));
    expect(res.status).toBe(201);
    expect(res.body.rank).toBeNull();
  });
});

describe('AC8 – admin deletes scores', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = createTestEnv();
  });

  it('admin → 204 and the entry disappears', async () => {
    const player = await registerPlayer(env);
    const created = await submitScore(env, player.token, scoreBody(3, 30));
    const admin = await createAdmin(env);
    const res = await request(env.app)
      .delete(`/api/scores/${created.body.id}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(204);
    expect((await request(env.app).get('/api/leaderboard')).body).toEqual([]);
  });

  it('unauthorised: a player → 403 and the entry stays', async () => {
    const player = await registerPlayer(env);
    const created = await submitScore(env, player.token, scoreBody(3, 30));
    const res = await request(env.app)
      .delete(`/api/scores/${created.body.id}`)
      .set('Authorization', `Bearer ${player.token}`);
    expect(res.status).toBe(403);
    expect((await request(env.app).get('/api/leaderboard')).body).toHaveLength(1);
  });

  it('unauthorised: no token → 401', async () => {
    const res = await request(env.app).delete('/api/scores/1');
    expect(res.status).toBe(401);
  });

  it('admin: unknown id → 404, invalid id → 400', async () => {
    const admin = await createAdmin(env);
    const auth = { Authorization: `Bearer ${admin.token}` };
    expect((await request(env.app).delete('/api/scores/999').set(auth)).status).toBe(404);
    expect((await request(env.app).delete('/api/scores/abc').set(auth)).status).toBe(400);
  });
});
