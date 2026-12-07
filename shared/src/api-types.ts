/** Types shared by the REST API (server) and its client (frontend). */
import type { RunSnapshot } from './snapshot';

export type Role = 'player' | 'admin';

export interface PublicUser {
  id: number;
  username: string;
  role: Role;
}

export interface AuthResponse {
  token: string;
  user: PublicUser;
}

export interface MeResponse {
  user: PublicUser;
  /** Highest score of this user, null if none yet (AC6). */
  personalBest: number | null;
}

export interface LeaderboardEntry {
  rank: number;
  id: number;
  username: string;
  score: number;
  kills: number;
  durationSeconds: number;
  level: number;
  createdAt: string;
}

export interface ScoreCreatedResponse {
  id: number;
  score: number;
  personalBest: number;
  isNewPersonalBest: boolean;
  /** 1-based leaderboard rank if the score is in the top 10, else null. */
  rank: number | null;
}

export interface SavedRunResponse {
  snapshot: RunSnapshot;
  updatedAt: string;
}

export interface ApiError {
  error: string;
  details?: string[];
}

/** Username/password rules (AC8), shared so the form and the API agree. */
export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/;
export const MIN_PASSWORD_LENGTH = 8;
/**
 * bcrypt only uses the first 72 bytes of a password, so longer passwords
 * would silently match any password with the same first 72 bytes.
 */
export const MAX_PASSWORD_BYTES = 72;

/** UTF-8 byte length (accented letters such as "á" take 2 bytes). */
export function passwordByteLength(password: string): number {
  return new TextEncoder().encode(password).length;
}
export const LEADERBOARD_SIZE = 10;
