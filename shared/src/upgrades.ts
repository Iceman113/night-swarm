import {
  BASE_DAMAGE,
  BASE_FIRE_INTERVAL,
  BASE_MAX_HP,
  BASE_MOVE_SPEED,
  BASE_PICKUP_RADIUS,
  MAX_UPGRADE_LEVEL,
  OFFER_SIZE,
} from './constants';
import { shuffle, type Rng } from './rng';

export const UPGRADE_IDS = [
  'might',
  'haste',
  'multishot',
  'swiftness',
  'vitality',
  'magnet',
  'pierce',
] as const;

export type UpgradeId = (typeof UPGRADE_IDS)[number];

/** AC3: shown when every upgrade is already at max level. */
export const HEAL_CARD_ID = 'heal' as const;

export type OfferId = UpgradeId | typeof HEAL_CARD_ID;

/** Current level of each upgrade (missing key = level 0). */
export type UpgradeLevels = Partial<Record<UpgradeId, number>>;

export interface UpgradeInfo {
  id: OfferId;
  name: string;
  description: string;
  icon: string;
}

export const UPGRADE_INFO: Record<OfferId, UpgradeInfo> = {
  might: { id: 'might', name: 'Might', description: '+25% projectile damage', icon: '⚔' },
  haste: { id: 'haste', name: 'Haste', description: 'Fire 10% more often', icon: '⚡' },
  multishot: { id: 'multishot', name: 'Multishot', description: '+1 projectile per volley', icon: '✦' },
  swiftness: { id: 'swiftness', name: 'Swiftness', description: '+10% movement speed', icon: '➶' },
  vitality: { id: 'vitality', name: 'Vitality', description: '+20 max HP and heal 20', icon: '♥' },
  magnet: { id: 'magnet', name: 'Magnet', description: '+30% XP pickup radius', icon: '◎' },
  pierce: { id: 'pierce', name: 'Pierce', description: 'Projectiles pass through +1 enemy', icon: '➹' },
  heal: { id: 'heal', name: 'Heal', description: 'Restore 30% of max HP', icon: '✚' },
};

export function isUpgradeId(value: unknown): value is UpgradeId {
  return typeof value === 'string' && (UPGRADE_IDS as readonly string[]).includes(value);
}

export function upgradeLevel(levels: UpgradeLevels, id: UpgradeId): number {
  return levels[id] ?? 0;
}

/** AC3: upgrades that are not yet at MAX_UPGRADE_LEVEL. */
export function getEligibleUpgrades(levels: UpgradeLevels): UpgradeId[] {
  return UPGRADE_IDS.filter((id) => upgradeLevel(levels, id) < MAX_UPGRADE_LEVEL);
}

/**
 * AC2 + AC3: picks the cards shown on level-up.
 * - up to OFFER_SIZE different, eligible upgrades in random order;
 * - fewer cards if fewer are eligible;
 * - a single Heal card if none are eligible.
 */
export function offerUpgrades(levels: UpgradeLevels, rng: Rng): OfferId[] {
  const eligible = getEligibleUpgrades(levels);
  if (eligible.length === 0) {
    return [HEAL_CARD_ID];
  }
  return shuffle(eligible, rng).slice(0, OFFER_SIZE);
}

export interface PlayerStats {
  damage: number;
  fireInterval: number;
  projectiles: number;
  moveSpeed: number;
  maxHp: number;
  pickupRadius: number;
  pierce: number;
}

/** Derives the player's combat stats from upgrade levels. */
export function computeStats(levels: UpgradeLevels): PlayerStats {
  const lvl = (id: UpgradeId) => upgradeLevel(levels, id);
  return {
    damage: BASE_DAMAGE * (1 + 0.25 * lvl('might')),
    fireInterval: BASE_FIRE_INTERVAL * (1 - 0.1 * lvl('haste')),
    projectiles: 1 + lvl('multishot'),
    moveSpeed: BASE_MOVE_SPEED * (1 + 0.1 * lvl('swiftness')),
    maxHp: BASE_MAX_HP + 20 * lvl('vitality'),
    pickupRadius: BASE_PICKUP_RADIUS * (1 + 0.3 * lvl('magnet')),
    pierce: lvl('pierce'),
  };
}
