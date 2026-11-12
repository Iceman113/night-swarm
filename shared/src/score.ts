import { MAX_RUN_SECONDS, MAX_SPAWN_RATE, SCORE_PER_KILL } from './constants';

/** AC4: score = kills × 10 + whole seconds survived. */
export function computeScore(kills: number, elapsedSeconds: number): number {
  return kills * SCORE_PER_KILL + Math.floor(elapsedSeconds);
}

export interface ScoreSubmission {
  score: number;
  kills: number;
  durationSeconds: number;
  level: number;
}

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: string[] };

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/**
 * AC5: server-side plausibility check of a submitted score.
 * The game runs in the browser, so the server cannot trust the numbers;
 * it rejects anything that the game rules make impossible.
 */
export function validateScoreSubmission(input: unknown): ValidationResult<ScoreSubmission> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['Body must be a JSON object'] };
  }
  const body = input as Record<string, unknown>;
  const errors: string[] = [];

  for (const field of ['score', 'kills', 'durationSeconds', 'level'] as const) {
    if (!isNonNegativeInteger(body[field])) {
      errors.push(`${field} must be a non-negative integer`);
    }
  }
  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const { score, kills, durationSeconds, level } = body as unknown as ScoreSubmission;

  if (level < 1) {
    errors.push('level must be at least 1');
  }
  if (durationSeconds > MAX_RUN_SECONDS) {
    errors.push(`durationSeconds must be at most ${MAX_RUN_SECONDS}`);
  }
  if (kills > MAX_SPAWN_RATE * durationSeconds) {
    errors.push(`kills cannot exceed ${MAX_SPAWN_RATE} × durationSeconds`);
  }
  if (score !== computeScore(kills, durationSeconds)) {
    errors.push(`score must equal kills × ${SCORE_PER_KILL} + durationSeconds`);
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, value: { score, kills, durationSeconds, level } };
}
