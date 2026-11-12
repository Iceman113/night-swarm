import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestEnv, registerPlayer, type TestEnv } from './helpers';

describe('AC8 – accounts', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = createTestEnv();
  });

  it('normal: register returns 201 with a token, and the token works on /api/me', async () => {
    const res = await request(env.app)
      .post('/api/auth/register')
      .send({ username: 'Night_Owl', password: 'password123' });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ username: 'Night_Owl', role: 'player' });
    expect(res.body.user.passwordHash).toBeUndefined();

    const me = await request(env.app).get('/api/me').set('Authorization', `Bearer ${res.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body).toEqual({ user: res.body.user, personalBest: null });
  });

  it('normal: login with correct credentials returns a token', async () => {
    await registerPlayer(env, 'alice', 'password123');
    const res = await request(env.app).post('/api/auth/login').send({ username: 'alice', password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
  });

  it.each([
    ['too short username', 'ab', 'password123'],
    ['too long username', 'a'.repeat(17), 'password123'],
    ['illegal character', 'bad-name', 'password123'],
    ['space in username', 'bad name', 'password123'],
    ['short password', 'goodname', 'short7!'],
  ])('invalid: %s → 400', async (_label, username, password) => {
    const res = await request(env.app).post('/api/auth/register').send({ username, password });
    expect(res.status).toBe(400);
    expect(res.body.details.length).toBeGreaterThan(0);
  });

  it('edge: username of exactly 3 and 16 characters and password of exactly 8 are accepted', async () => {
    for (const username of ['abc', 'a'.repeat(16)]) {
      const res = await request(env.app).post('/api/auth/register').send({ username, password: '12345678' });
      expect(res.status).toBe(201);
    }
  });

  it('invalid: missing body → 400', async () => {
    const res = await request(env.app).post('/api/auth/register');
    expect(res.status).toBe(400);
  });

  it('invalid: duplicate username → 409, also with different letter case', async () => {
    await registerPlayer(env, 'alice');
    const same = await request(env.app).post('/api/auth/register').send({ username: 'alice', password: 'password123' });
    const otherCase = await request(env.app).post('/api/auth/register').send({ username: 'ALICE', password: 'password123' });
    expect(same.status).toBe(409);
    expect(otherCase.status).toBe(409);
  });

  it('invalid: wrong password and unknown user give the same generic 401', async () => {
    await registerPlayer(env, 'alice', 'password123');
    const wrongPw = await request(env.app).post('/api/auth/login').send({ username: 'alice', password: 'nope-nope' });
    const noUser = await request(env.app).post('/api/auth/login').send({ username: 'bob', password: 'password123' });
    expect(wrongPw.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPw.body.error).toBe('Invalid username or password');
    expect(noUser.body.error).toBe(wrongPw.body.error);
  });

  it('invalid: malformed JSON → 400 JSON error', async () => {
    const res = await request(env.app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"username": ');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Malformed JSON body');
  });

  it('invalid: /api/me without a token → 401', async () => {
    const res = await request(env.app).get('/api/me');
    expect(res.status).toBe(401);
  });

  it('invalid: a token signed with another secret → 401', async () => {
    const res = await request(env.app)
      .get('/api/me')
      .set('Authorization', 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.invalidsignature');
    expect(res.status).toBe(401);
  });
});
