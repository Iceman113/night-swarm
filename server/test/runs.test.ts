import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestEnv, registerPlayer, validSnapshot, type TestEnv } from './helpers';

describe('AC7 – saved runs', () => {
  let env: TestEnv;
  let auth: { Authorization: string };
  beforeEach(async () => {
    env = createTestEnv();
    auth = { Authorization: `Bearer ${(await registerPlayer(env)).token}` };
  });

  it('normal: save then load returns the same snapshot', async () => {
    const put = await request(env.app).put('/api/runs/current').set(auth).send(validSnapshot);
    expect(put.status).toBe(200);
    const get = await request(env.app).get('/api/runs/current').set(auth);
    expect(get.status).toBe(200);
    expect(get.body.snapshot).toEqual(validSnapshot);
    expect(get.body.updatedAt).toEqual(expect.any(String));
  });

  it('edge: no saved run → 404', async () => {
    const res = await request(env.app).get('/api/runs/current').set(auth);
    expect(res.status).toBe(404);
  });

  it('edge: a newer save overwrites the older one (one save per player)', async () => {
    await request(env.app).put('/api/runs/current').set(auth).send(validSnapshot);
    env.tick(15000);
    const newer = { ...validSnapshot, elapsed: 90.5, kills: 40 };
    await request(env.app).put('/api/runs/current').set(auth).send(newer);
    const get = await request(env.app).get('/api/runs/current').set(auth);
    expect(get.body.snapshot).toEqual(newer);
    const count = env.ctx.db.prepare('SELECT COUNT(*) AS n FROM saved_runs').get() as { n: number };
    expect(count.n).toBe(1);
  });

  it('saves are private: another player cannot see mine', async () => {
    await request(env.app).put('/api/runs/current').set(auth).send(validSnapshot);
    const other = await registerPlayer(env, 'player2');
    const res = await request(env.app).get('/api/runs/current').set('Authorization', `Bearer ${other.token}`);
    expect(res.status).toBe(404);
  });

  it('delete removes the save', async () => {
    await request(env.app).put('/api/runs/current').set(auth).send(validSnapshot);
    expect((await request(env.app).delete('/api/runs/current').set(auth)).status).toBe(204);
    expect((await request(env.app).get('/api/runs/current').set(auth)).status).toBe(404);
  });

  it('invalid: a tampered snapshot → 400 and the old save is kept', async () => {
    await request(env.app).put('/api/runs/current').set(auth).send(validSnapshot);
    const bad = await request(env.app)
      .put('/api/runs/current')
      .set(auth)
      .send({ ...validSnapshot, upgrades: { might: 99 } });
    expect(bad.status).toBe(400);
    const get = await request(env.app).get('/api/runs/current').set(auth);
    expect(get.body.snapshot).toEqual(validSnapshot);
  });

  it('invalid: guests cannot save → 401', async () => {
    const res = await request(env.app).put('/api/runs/current').send(validSnapshot);
    expect(res.status).toBe(401);
  });
});
