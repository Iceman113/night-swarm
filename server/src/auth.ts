import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { PublicUser } from '@night-swarm/shared';
import type { AppContext } from './context';
import { findUserById, toPublicUser } from './repositories';

const TOKEN_LIFETIME = '7d';

export function hashPassword(password: string, rounds: number): string {
  return bcrypt.hashSync(password, rounds);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function signToken(user: PublicUser, secret: string): string {
  return jwt.sign({ sub: String(user.id), role: user.role }, secret, { expiresIn: TOKEN_LIFETIME });
}

/** The logged-in user attached by `requireAuth`. */
export function currentUser(res: Response): PublicUser {
  return res.locals.user as PublicUser;
}

/** AC5/AC8: missing or invalid token → 401. The user is re-read from the DB on every request. */
export function requireAuth(ctx: AppContext) {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.header('authorization') ?? '';
    const [scheme, token] = header.split(' ');
    // The auth scheme name is case-insensitive (RFC 7235), so "bearer" works too.
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    try {
      const payload = jwt.verify(token, ctx.jwtSecret) as jwt.JwtPayload;
      const user = findUserById(ctx.db, Number(payload.sub));
      if (!user) throw new Error('User no longer exists');
      res.locals.user = toPublicUser(user);
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}

/** AC8: only admins may continue; others get 403. Use after requireAuth. */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (currentUser(res).role !== 'admin') {
    res.status(403).json({ error: 'Admin role required' });
    return;
  }
  next();
}
