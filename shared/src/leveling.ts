import { XP_PER_LEVEL } from './constants';

/** AC2: XP required to go from `level` to `level + 1`. */
export function xpToNextLevel(level: number): number {
  return XP_PER_LEVEL * level;
}

export interface XpResult {
  level: number;
  xp: number;
  /** How many level-ups happened (each one gives an upgrade choice). */
  levelsGained: number;
}

/**
 * AC2: adds XP and resolves level-ups.
 * Extra XP carries over; several thresholds can be crossed at once.
 *
 * Example: level 1, 0 XP, +7 XP → level 2 with 2 XP (threshold was 5).
 */
export function addXp(level: number, xp: number, amount: number): XpResult {
  if (!Number.isInteger(amount) || amount < 0) {
    throw new RangeError(`XP amount must be a non-negative integer, got ${amount}`);
  }
  let currentLevel = level;
  let currentXp = xp + amount;
  let levelsGained = 0;
  while (currentXp >= xpToNextLevel(currentLevel)) {
    currentXp -= xpToNextLevel(currentLevel);
    currentLevel += 1;
    levelsGained += 1;
  }
  return { level: currentLevel, xp: currentXp, levelsGained };
}
