import { Router } from 'express';
import {
  MIN_PASSWORD_LENGTH,
  USERNAME_PATTERN,
  type AuthResponse,
  type MeResponse,
} from '@night-swarm/shared';
import { currentUser, hashPassword, requireAuth, signToken, verifyPassword } from '../auth';
import type { AppContext } from '../context';
import { createUser, findUserByUsername, getPersonalBest, toPublicUser } from '../repositories';

/** AC8: returns the list of problems with a registration request. */
export function validateCredentials(body: unknown): string[] {
  const { username, password } = (body ?? {}) as Record<string, unknown>;
  const errors: string[] = [];
  if (typeof username !== 'string' || !USERNAME_PATTERN.test(username)) {
    errors.push('Username must be 3–16 characters: letters, digits or underscore');
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    errors.push(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  return errors;
}

export function authRouter(ctx: AppContext): Router {
  const router = Router();

  // AC8: register → 201, invalid → 400, duplicate (case-insensitive) → 409
  router.post('/auth/register', (req, res) => {
    const errors = validateCredentials(req.body);
    if (errors.length > 0) {
      res.status(400).json({ error: 'Invalid registration data', details: errors });
      return;
    }
    const { username, password } = req.body as { username: string; password: string };
    if (findUserByUsername(ctx.db, username)) {
      res.status(409).json({ error: 'Username is already taken' });
      return;
    }
    const user = createUser(ctx.db, username, hashPassword(password, ctx.bcryptRounds), 'player', ctx.clock);
    const body: AuthResponse = { token: signToken(user, ctx.jwtSecret), user: toPublicUser(user) };
    res.status(201).json(body);
  });

  // AC8: wrong username or password → 401 with the same generic message
  router.post('/auth/login', (req, res) => {
    const { username, password } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
      res.status(400).json({ error: 'Username and password are required' });
      return;
    }
    const user = findUserByUsername(ctx.db, username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password' });
      return;
    }
    const body: AuthResponse = { token: signToken(user, ctx.jwtSecret), user: toPublicUser(user) };
    res.json(body);
  });

  router.get('/me', requireAuth(ctx), (_req, res) => {
    const user = currentUser(res);
    const body: MeResponse = { user, personalBest: getPersonalBest(ctx.db, user.id) };
    res.json(body);
  });

  return router;
}
