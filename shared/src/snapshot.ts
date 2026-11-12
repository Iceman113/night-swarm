/**
 * AC7: saving and restoring a run.
 *
 * Only run-level progress is saved. Enemies, projectiles and gems are NOT
 * saved (documented uncertainty): on resume the field is cleared and the
 * player gets RESUME_INVULNERABILITY_SECONDS of invulnerability.
 */
import {
  MAX_RUN_SECONDS,
  MAX_SPAWN_RATE,
  MAX_UPGRADE_LEVEL,
  RESUME_INVULNERABILITY_SECONDS,
} from './constants';
import { createGame, type GameState } from './engine';
import { xpToNextLevel } from './leveling';
import type { ValidationResult } from './score';
import { UPGRADE_IDS, computeStats, isUpgradeId, type UpgradeLevels } from './upgrades';

export const SNAPSHOT_VERSION = 1;

export interface RunSnapshot {
  version: typeof SNAPSHOT_VERSION;
  level: number;
  xp: number;
  hp: number;
  upgrades: UpgradeLevels;
  elapsed: number;
  kills: number;
  pendingLevelUps: number;
  rngState: number;
}

export function createSnapshot(state: GameState): RunSnapshot {
  if (state.status === 'gameover') {
    throw new Error('A finished run cannot be saved');
  }
  return {
    version: SNAPSHOT_VERSION,
    level: state.level,
    xp: state.xp,
    hp: state.player.hp,
    upgrades: { ...state.upgrades },
    elapsed: state.elapsed,
    kills: state.kills,
    pendingLevelUps: state.pendingLevelUps,
    rngState: state.rngState,
  };
}

/**
 * Rebuilds a playable state from a snapshot. The run starts paused so the
 * player can get ready; it begins when the client calls resumeGame().
 */
export function restoreFromSnapshot(snapshot: RunSnapshot): GameState {
  const state = createGame(snapshot.rngState);
  state.level = snapshot.level;
  state.xp = snapshot.xp;
  state.upgrades = { ...snapshot.upgrades };
  state.elapsed = snapshot.elapsed;
  state.kills = snapshot.kills;
  state.spawned = snapshot.kills;
  state.pendingLevelUps = snapshot.pendingLevelUps;
  state.player.hp = snapshot.hp;
  state.player.invulnerableUntil = snapshot.elapsed + RESUME_INVULNERABILITY_SECONDS;
  state.status = 'paused';
  return state;
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Server-side validation of a snapshot sent by the client (PUT /api/runs/current). */
export function validateSnapshot(input: unknown): ValidationResult<RunSnapshot> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['Snapshot must be a JSON object'] };
  }
  const s = input as Record<string, unknown>;
  const errors: string[] = [];

  if (s.version !== SNAPSHOT_VERSION) errors.push(`version must be ${SNAPSHOT_VERSION}`);
  if (!isInt(s.level) || s.level < 1) errors.push('level must be an integer ≥ 1');
  if (!isInt(s.xp) || s.xp < 0) errors.push('xp must be a non-negative integer');
  if (!isFiniteNumber(s.elapsed) || s.elapsed < 0 || s.elapsed >= MAX_RUN_SECONDS) {
    errors.push(`elapsed must be between 0 and ${MAX_RUN_SECONDS} seconds`);
  }
  if (!isInt(s.kills) || s.kills < 0) errors.push('kills must be a non-negative integer');
  if (!isInt(s.pendingLevelUps) || s.pendingLevelUps < 0) {
    errors.push('pendingLevelUps must be a non-negative integer');
  }
  if (!isInt(s.rngState)) errors.push('rngState must be an integer');

  const upgrades: UpgradeLevels = {};
  if (typeof s.upgrades !== 'object' || s.upgrades === null || Array.isArray(s.upgrades)) {
    errors.push('upgrades must be an object');
  } else {
    for (const [key, value] of Object.entries(s.upgrades)) {
      if (!isUpgradeId(key)) {
        errors.push(`unknown upgrade "${key}"`);
      } else if (!isInt(value) || value < 0 || value > MAX_UPGRADE_LEVEL) {
        errors.push(`upgrade "${key}" must be between 0 and ${MAX_UPGRADE_LEVEL}`);
      } else {
        upgrades[key] = value;
      }
    }
  }

  if (errors.length === 0) {
    const level = s.level as number;
    const maxHp = computeStats(upgrades).maxHp;
    if ((s.xp as number) >= xpToNextLevel(level)) errors.push('xp must be below the next level threshold');
    if (!isFiniteNumber(s.hp) || s.hp <= 0 || s.hp > maxHp) errors.push(`hp must be in (0, ${maxHp}]`);
    if ((s.kills as number) > MAX_SPAWN_RATE * Math.ceil(s.elapsed as number)) {
      errors.push('kills are not plausible for the elapsed time');
    }
  } else if (!isFiniteNumber(s.hp)) {
    errors.push('hp must be a number');
  }

  if (errors.length > 0) return { ok: false, errors };

  const ordered: UpgradeLevels = {};
  for (const id of UPGRADE_IDS) if (upgrades[id] !== undefined) ordered[id] = upgrades[id];

  return {
    ok: true,
    value: {
      version: SNAPSHOT_VERSION,
      level: s.level as number,
      xp: s.xp as number,
      hp: s.hp as number,
      upgrades: ordered,
      elapsed: s.elapsed as number,
      kills: s.kills as number,
      pendingLevelUps: s.pendingLevelUps as number,
      rngState: s.rngState as number,
    },
  };
}
