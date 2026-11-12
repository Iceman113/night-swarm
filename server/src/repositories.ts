/**
 * All SQL lives here. Route handlers call these functions and never write SQL.
 */
import {
  LEADERBOARD_SIZE,
  type LeaderboardEntry,
  type PublicUser,
  type Role,
  type RunSnapshot,
  type ScoreSubmission,
} from '@night-swarm/shared';
import type { Db } from './db';

/** Clock is injectable so tests can control timestamps. */
export type Clock = () => Date;
export const systemClock: Clock = () => new Date();

interface UserRow {
  id: number;
  username: string;
  password_hash: string;
  role: Role;
  created_at: string;
}

export interface StoredUser extends PublicUser {
  passwordHash: string;
}

function toUser(row: UserRow): StoredUser {
  return { id: row.id, username: row.username, role: row.role, passwordHash: row.password_hash };
}

export function toPublicUser(user: StoredUser): PublicUser {
  return { id: user.id, username: user.username, role: user.role };
}

// ---------- users ----------

export function findUserByUsername(db: Db, username: string): StoredUser | null {
  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as UserRow | undefined;
  return row ? toUser(row) : null;
}

export function findUserById(db: Db, id: number): StoredUser | null {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
  return row ? toUser(row) : null;
}

export function createUser(
  db: Db,
  username: string,
  passwordHash: string,
  role: Role,
  clock: Clock,
): StoredUser {
  const info = db
    .prepare('INSERT INTO users (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)')
    .run(username, passwordHash, role, clock().toISOString());
  return findUserById(db, Number(info.lastInsertRowid))!;
}

export function setUserRole(db: Db, id: number, role: Role): void {
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
}

// ---------- scores ----------

export function insertScore(db: Db, userId: number, s: ScoreSubmission, clock: Clock): number {
  const info = db
    .prepare(
      `INSERT INTO scores (user_id, score, kills, duration_seconds, level, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(userId, s.score, s.kills, s.durationSeconds, s.level, clock().toISOString());
  return Number(info.lastInsertRowid);
}

/** AC6: highest score of a user, or null. */
export function getPersonalBest(db: Db, userId: number): number | null {
  const row = db.prepare('SELECT MAX(score) AS best FROM scores WHERE user_id = ?').get(userId) as {
    best: number | null;
  };
  return row.best;
}

interface LeaderboardRow {
  id: number;
  username: string;
  score: number;
  kills: number;
  duration_seconds: number;
  level: number;
  created_at: string;
}

/** AC6: top 10, highest first; ties → earlier submission first. */
export function getLeaderboard(db: Db, limit = LEADERBOARD_SIZE): LeaderboardEntry[] {
  const rows = db
    .prepare(
      `SELECT s.id, u.username, s.score, s.kills, s.duration_seconds, s.level, s.created_at
       FROM scores s JOIN users u ON u.id = s.user_id
       ORDER BY s.score DESC, s.created_at ASC, s.id ASC
       LIMIT ?`,
    )
    .all(limit) as LeaderboardRow[];
  return rows.map((r, i) => ({
    rank: i + 1,
    id: r.id,
    username: r.username,
    score: r.score,
    kills: r.kills,
    durationSeconds: r.duration_seconds,
    level: r.level,
    createdAt: r.created_at,
  }));
}

export function deleteScore(db: Db, id: number): boolean {
  return db.prepare('DELETE FROM scores WHERE id = ?').run(id).changes > 0;
}

// ---------- saved runs (AC7: one per user) ----------

export function getSavedRun(db: Db, userId: number): { snapshot: RunSnapshot; updatedAt: string } | null {
  const row = db.prepare('SELECT snapshot, updated_at FROM saved_runs WHERE user_id = ?').get(userId) as
    | { snapshot: string; updated_at: string }
    | undefined;
  return row ? { snapshot: JSON.parse(row.snapshot) as RunSnapshot, updatedAt: row.updated_at } : null;
}

/** Insert or overwrite: a newer save replaces the old one. */
export function upsertSavedRun(db: Db, userId: number, snapshot: RunSnapshot, clock: Clock): string {
  const updatedAt = clock().toISOString();
  db.prepare(
    `INSERT INTO saved_runs (user_id, snapshot, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET snapshot = excluded.snapshot, updated_at = excluded.updated_at`,
  ).run(userId, JSON.stringify(snapshot), updatedAt);
  return updatedAt;
}

export function deleteSavedRun(db: Db, userId: number): void {
  db.prepare('DELETE FROM saved_runs WHERE user_id = ?').run(userId);
}
