import request from 'supertest';
import { createApp } from '../src/app';
import { hashPassword } from '../src/auth';
import type { AppContext } from '../src/context';
import { openDatabase } from '../src/db';
import { createUser } from '../src/repositories';

export interface TestEnv {
  ctx: AppContext;
  app: ReturnType<typeof createApp>;
  /** Advances the fake clock by `ms` milliseconds. */
  tick: (ms?: number) => void;
}

/** Fresh app with an in-memory database and a controllable clock. */
export function createTestEnv(): TestEnv {
  let now = Date.parse('2026-10-01T12:00:00.000Z');
  const ctx: AppContext = {
    db: openDatabase(':memory:'),
    jwtSecret: 'test-secret',
    bcryptRounds: 4,
    clock: () => new Date(now),
  };
  return {
    ctx,
    app: createApp(ctx),
    tick: (ms = 1000) => {
      now += ms;
    },
  };
}

export async function registerPlayer(env: TestEnv, username = 'player1', password = 'password123') {
  const res = await request(env.app).post('/api/auth/register').send({ username, password });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as { token: string; user: { id: number; username: string; role: string } };
}

export async function createAdmin(env: TestEnv, username = 'admin', password = 'adminpass1') {
  createUser(env.ctx.db, username, hashPassword(password, 4), 'admin', env.ctx.clock);
  const res = await request(env.app).post('/api/auth/login').send({ username, password });
  return res.body as { token: string };
}

/** A valid score body for the given kills and duration (AC4 formula). */
export function scoreBody(kills: number, durationSeconds: number, level = 2) {
  return { score: kills * 10 + durationSeconds, kills, durationSeconds, level };
}

export async function submitScore(env: TestEnv, token: string, body: object) {
  return request(env.app).post('/api/scores').set('Authorization', `Bearer ${token}`).send(body);
}

export const validSnapshot = {
  version: 1,
  level: 3,
  xp: 4,
  hp: 80,
  upgrades: { might: 1, haste: 1 },
  elapsed: 75.5,
  kills: 30,
  pendingLevelUps: 0,
  rngState: 12345,
};
