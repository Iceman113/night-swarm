import { describe, expect, it } from 'vitest';
import {
  HEAL_CARD_ID,
  MAX_UPGRADE_LEVEL,
  UPGRADE_IDS,
  computeStats,
  createRng,
  getEligibleUpgrades,
  offerUpgrades,
  type UpgradeLevels,
} from '../src';

const allAtMax = (): UpgradeLevels =>
  Object.fromEntries(UPGRADE_IDS.map((id) => [id, MAX_UPGRADE_LEVEL]));

describe('AC2/AC3 – upgrade offers', () => {
  it('normal: offers exactly 3 different upgrades', () => {
    for (let seed = 0; seed < 50; seed++) {
      const offer = offerUpgrades({}, createRng(seed));
      expect(offer).toHaveLength(3);
      expect(new Set(offer).size).toBe(3);
    }
  });

  it('is deterministic for the same seed', () => {
    expect(offerUpgrades({}, createRng(7))).toEqual(offerUpgrades({}, createRng(7)));
  });

  it('edge: an upgrade at max level is never offered', () => {
    const levels: UpgradeLevels = { might: MAX_UPGRADE_LEVEL, haste: 4 };
    expect(getEligibleUpgrades(levels)).not.toContain('might');
    expect(getEligibleUpgrades(levels)).toContain('haste');
    for (let seed = 0; seed < 200; seed++) {
      expect(offerUpgrades(levels, createRng(seed))).not.toContain('might');
    }
  });

  it('edge: with fewer than 3 eligible upgrades only those are shown', () => {
    const levels = { ...allAtMax(), magnet: 2, pierce: 0 };
    const offer = offerUpgrades(levels, createRng(1));
    expect(offer).toHaveLength(2);
    expect([...offer].sort()).toEqual(['magnet', 'pierce']);
  });

  it('edge: with no eligible upgrade a single Heal card is shown', () => {
    expect(offerUpgrades(allAtMax(), createRng(1))).toEqual([HEAL_CARD_ID]);
  });
});

describe('derived stats', () => {
  it('base fire interval is 1.0 s (AC1) and haste shortens it', () => {
    expect(computeStats({}).fireInterval).toBe(1);
    expect(computeStats({ haste: 2 }).fireInterval).toBeCloseTo(0.8);
  });

  it('vitality raises max HP by 20 per level', () => {
    expect(computeStats({ vitality: 3 }).maxHp).toBe(160);
  });
});
