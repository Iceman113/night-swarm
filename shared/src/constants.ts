/**
 * Game-wide constants. Values referenced by the acceptance criteria
 * (SPECIFICATION.md) are marked with the AC number.
 */

/** Fixed simulation step: 60 updates per second (fixed timestep). */
export const TICK_SECONDS = 1 / 60;

/** AC2: XP needed to level up = XP_PER_LEVEL * current level. */
export const XP_PER_LEVEL = 5;

/** AC1: XP granted by a single gem. */
export const GEM_XP = 1;

/** AC1: base auto-fire interval in seconds (before upgrades). */
export const BASE_FIRE_INTERVAL = 1.0;

/** AC3: an upgrade cannot be raised above this level. */
export const MAX_UPGRADE_LEVEL = 5;

/** AC3: number of upgrade cards offered on level-up. */
export const OFFER_SIZE = 3;

/** AC3: fallback card heals this fraction of max HP. */
export const HEAL_CARD_FRACTION = 0.3;

/** AC4: points per kill in the score formula. */
export const SCORE_PER_KILL = 10;

/** AC5: longest accepted run (seconds). The game ends itself at this time. */
export const MAX_RUN_SECONDS = 1800;

/** AC5 + difficulty: spawn rate never exceeds this many enemies per second. */
export const MAX_SPAWN_RATE = 5;

/** Difficulty: starting spawn rate (enemies / second). */
export const BASE_SPAWN_RATE = 1;

/** Difficulty: spawn rate grows by this factor every SPAWN_GROWTH_INTERVAL seconds. */
export const SPAWN_GROWTH_FACTOR = 1.1;
export const SPAWN_GROWTH_INTERVAL = 30;

/** AC7: autosave period in game seconds. */
export const AUTOSAVE_INTERVAL_SECONDS = 15;

/** AC7: invulnerability granted after resuming a saved run. */
export const RESUME_INVULNERABILITY_SECONDS = 3;

/** Invulnerability after taking a hit (prevents instant death by a crowd). */
export const HIT_INVULNERABILITY_SECONDS = 0.5;

/** Player base stats. */
export const PLAYER_RADIUS = 14;
export const BASE_MAX_HP = 100;
export const BASE_MOVE_SPEED = 160;
export const BASE_DAMAGE = 10;
export const BASE_PICKUP_RADIUS = 80;

/** Projectile behaviour. */
export const PROJECTILE_SPEED = 440;
export const PROJECTILE_RADIUS = 5;
export const PROJECTILE_TTL = 1.6;

/** Enemies appear on a ring this far from the player (just outside the view). */
export const SPAWN_DISTANCE = 620;
/** Enemies farther than this are moved back to the spawn ring. */
export const DESPAWN_DISTANCE = 1100;

/** Gems inside the pickup radius fly to the player at this speed. */
export const GEM_MAGNET_SPEED = 380;
export const GEM_COLLECT_DISTANCE = 18;
