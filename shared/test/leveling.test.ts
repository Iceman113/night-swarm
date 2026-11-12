import { describe, expect, it } from 'vitest';
import { addXp, xpToNextLevel } from '../src';

describe('AC2 – XP thresholds and carry-over', () => {
  it('needs 5 × level XP for the next level', () => {
    expect(xpToNextLevel(1)).toBe(5);
    expect(xpToNextLevel(2)).toBe(10);
    expect(xpToNextLevel(7)).toBe(35);
  });

  it('normal: below the threshold nothing happens', () => {
    expect(addXp(1, 3, 1)).toEqual({ level: 1, xp: 4, levelsGained: 0 });
  });

  it('edge: reaching the threshold exactly levels up with 0 XP left', () => {
    expect(addXp(1, 4, 1)).toEqual({ level: 2, xp: 0, levelsGained: 1 });
  });

  it('edge: extra XP carries over (7 XP at level 1 → level 2 with 2 XP)', () => {
    expect(addXp(1, 0, 7)).toEqual({ level: 2, xp: 2, levelsGained: 1 });
  });

  it('edge: crossing several thresholds at once gives several level-ups', () => {
    // level 1 → 2 costs 5, level 2 → 3 costs 10, leaving 5 of 20
    expect(addXp(1, 0, 20)).toEqual({ level: 3, xp: 5, levelsGained: 2 });
  });

  it('invalid: negative or fractional XP is rejected', () => {
    expect(() => addXp(1, 0, -1)).toThrow(RangeError);
    expect(() => addXp(1, 0, 0.5)).toThrow(RangeError);
  });
});
