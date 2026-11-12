/**
 * Night Swarm simulation core.
 *
 * Pure TypeScript, no DOM: the React client calls `step()` 60 times per
 * game-second and only draws the resulting state. Because all randomness
 * goes through `state.rngState`, a run is fully reproducible from its seed,
 * which is what makes the rules unit-testable.
 */
import {
  DESPAWN_DISTANCE,
  GEM_COLLECT_DISTANCE,
  GEM_MAGNET_SPEED,
  GEM_XP,
  HEAL_CARD_FRACTION,
  HIT_INVULNERABILITY_SECONDS,
  MAX_RUN_SECONDS,
  MAX_SPAWN_RATE,
  BASE_SPAWN_RATE,
  PLAYER_RADIUS,
  PROJECTILE_RADIUS,
  PROJECTILE_SPEED,
  PROJECTILE_TTL,
  SPAWN_DISTANCE,
  SPAWN_GROWTH_FACTOR,
  SPAWN_GROWTH_INTERVAL,
  MAX_UPGRADE_LEVEL,
} from './constants';
import { addXp } from './leveling';
import { mulberry32Step, type Rng } from './rng';
import { computeScore } from './score';
import {
  HEAL_CARD_ID,
  computeStats,
  offerUpgrades,
  upgradeLevel,
  type OfferId,
  type UpgradeLevels,
} from './upgrades';

export type GameStatus = 'running' | 'levelup' | 'paused' | 'gameover';
export type EnemyKind = 'bat' | 'ghoul';

export interface Player {
  x: number;
  y: number;
  hp: number;
  /** Game time (seconds) until which the player cannot be damaged. */
  invulnerableUntil: number;
  /** Last non-zero facing direction, used for drawing. */
  facingX: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  /** Game time of the last hit (for the hit flash). */
  hitAt: number;
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  /** How many more enemies this projectile can hit. */
  remainingHits: number;
  ttl: number;
  hitIds: number[];
}

export interface Gem {
  id: number;
  x: number;
  y: number;
  value: number;
}

export interface GameState {
  status: GameStatus;
  /** Game seconds survived (pauses do not count). */
  elapsed: number;
  kills: number;
  level: number;
  xp: number;
  /** Level-ups that still need an upgrade choice (AC2: shown one after another). */
  pendingLevelUps: number;
  /** Cards currently offered, or null when no choice is open. */
  offer: OfferId[] | null;
  upgrades: UpgradeLevels;
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
  gems: Gem[];
  fireCooldown: number;
  spawnAccumulator: number;
  /** Total enemies ever spawned in this run (kills can never exceed it). */
  spawned: number;
  nextId: number;
  rngState: number;
  /** True if the run ended by surviving MAX_RUN_SECONDS. */
  victory: boolean;
  /** Tests switch this off to control exactly which enemies exist. */
  spawningEnabled: boolean;
}

export interface InputState {
  /** Horizontal direction, -1..1 */
  dx: number;
  /** Vertical direction, -1..1 (positive = down) */
  dy: number;
}

export const NO_INPUT: InputState = { dx: 0, dy: 0 };

/** RNG bound to the state: every call advances `state.rngState`. */
export function stateRng(state: GameState): Rng {
  return () => {
    const [next, value] = mulberry32Step(state.rngState);
    state.rngState = next;
    return value;
  };
}

export function createGame(seed: number): GameState {
  const stats = computeStats({});
  return {
    status: 'running',
    elapsed: 0,
    kills: 0,
    level: 1,
    xp: 0,
    pendingLevelUps: 0,
    offer: null,
    upgrades: {},
    player: { x: 0, y: 0, hp: stats.maxHp, invulnerableUntil: 0, facingX: 1 },
    enemies: [],
    projectiles: [],
    gems: [],
    fireCooldown: 0,
    spawnAccumulator: 0,
    spawned: 0,
    nextId: 1,
    rngState: seed | 0,
    victory: false,
    spawningEnabled: true,
  };
}

/** Difficulty: +10% every 30 s, capped at MAX_SPAWN_RATE enemies/second. */
export function spawnRate(elapsedSeconds: number): number {
  const steps = Math.floor(elapsedSeconds / SPAWN_GROWTH_INTERVAL);
  return Math.min(BASE_SPAWN_RATE * SPAWN_GROWTH_FACTOR ** steps, MAX_SPAWN_RATE);
}

export function currentScore(state: GameState): number {
  return computeScore(state.kills, state.elapsed);
}

function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

/** Creates an enemy of the given kind at (x, y). HP grows slowly with time. */
export function makeEnemy(state: GameState, kind: EnemyKind, x: number, y: number): Enemy {
  const toughness = 1 + state.elapsed / 120;
  const base =
    kind === 'bat'
      ? { hp: 8, speed: 95, damage: 6, radius: 10 }
      : { hp: 22, speed: 55, damage: 12, radius: 15 };
  const hp = Math.round(base.hp * toughness);
  return {
    id: state.nextId++,
    kind,
    x,
    y,
    hp,
    maxHp: hp,
    speed: base.speed,
    damage: base.damage,
    radius: base.radius,
    hitAt: -1,
  };
}

/** Places an enemy on the spawn ring around the player. */
function spawnEnemy(state: GameState, rng: Rng): void {
  const angle = rng() * Math.PI * 2;
  const ghoulChance = Math.min(0.15 + state.elapsed / 600, 0.6);
  const kind: EnemyKind = rng() < ghoulChance ? 'ghoul' : 'bat';
  const x = state.player.x + Math.cos(angle) * SPAWN_DISTANCE;
  const y = state.player.y + Math.sin(angle) * SPAWN_DISTANCE;
  state.enemies.push(makeEnemy(state, kind, x, y));
  state.spawned += 1;
}

/** AC1: fire one volley at the nearest enemies. Returns false if no target. */
function fireVolley(state: GameState): boolean {
  if (state.enemies.length === 0) return false;
  const stats = computeStats(state.upgrades);
  const { x, y } = state.player;
  const sorted = [...state.enemies].sort(
    (a, b) => distance(x, y, a.x, a.y) - distance(x, y, b.x, b.y),
  );
  for (let i = 0; i < stats.projectiles; i++) {
    // With fewer enemies than projectiles, extra shots go to the nearest again.
    const target = sorted[i % sorted.length];
    const d = distance(x, y, target.x, target.y) || 1;
    state.projectiles.push({
      id: state.nextId++,
      x,
      y,
      vx: ((target.x - x) / d) * PROJECTILE_SPEED,
      vy: ((target.y - y) / d) * PROJECTILE_SPEED,
      damage: stats.damage,
      remainingHits: 1 + stats.pierce,
      ttl: PROJECTILE_TTL,
      hitIds: [],
    });
  }
  return true;
}

/** AC2: opens the next upgrade choice if there is a pending level-up. */
function openLevelUpIfPending(state: GameState): void {
  if (state.pendingLevelUps > 0 && state.offer === null) {
    state.offer = offerUpgrades(state.upgrades, stateRng(state));
    state.status = 'levelup';
  }
}

/** Gives XP to the player and queues the resulting level-ups. */
export function grantXp(state: GameState, amount: number): void {
  const result = addXp(state.level, state.xp, amount);
  state.level = result.level;
  state.xp = result.xp;
  state.pendingLevelUps += result.levelsGained;
}

function endRun(state: GameState, victory: boolean): void {
  state.status = 'gameover';
  state.victory = victory;
  state.offer = null;
}

/**
 * Advances the simulation by `dt` seconds. Only does anything while running.
 * Mutates and returns `state`.
 */
export function step(state: GameState, input: InputState, dt: number): GameState {
  if (state.status !== 'running') return state;
  const rng = stateRng(state);
  const stats = computeStats(state.upgrades);
  const player = state.player;

  // Time and the 30-minute limit (AC5: runs are never longer than MAX_RUN_SECONDS).
  state.elapsed = Math.min(state.elapsed + dt, MAX_RUN_SECONDS);

  // 1. Player movement (diagonal movement is normalised).
  const len = Math.hypot(input.dx, input.dy);
  if (len > 0) {
    player.x += (input.dx / len) * stats.moveSpeed * dt;
    player.y += (input.dy / len) * stats.moveSpeed * dt;
    if (input.dx !== 0) player.facingX = Math.sign(input.dx);
  }

  // 2. Spawning: accumulate fractional enemies so the rate is exact.
  if (state.spawningEnabled) state.spawnAccumulator += spawnRate(state.elapsed) * dt;
  while (state.spawnAccumulator >= 1) {
    state.spawnAccumulator -= 1;
    spawnEnemy(state, rng);
  }

  // 3. Enemies chase the player; stragglers are moved back to the spawn ring.
  for (const enemy of state.enemies) {
    const d = distance(enemy.x, enemy.y, player.x, player.y);
    if (d > DESPAWN_DISTANCE) {
      const angle = rng() * Math.PI * 2;
      enemy.x = player.x + Math.cos(angle) * SPAWN_DISTANCE;
      enemy.y = player.y + Math.sin(angle) * SPAWN_DISTANCE;
      continue;
    }
    if (d > 0) {
      enemy.x += ((player.x - enemy.x) / d) * enemy.speed * dt;
      enemy.y += ((player.y - enemy.y) / d) * enemy.speed * dt;
    }
  }

  // 4. Contact damage with short invulnerability after each hit.
  if (state.elapsed >= player.invulnerableUntil) {
    const attacker = state.enemies.find(
      (e) => distance(e.x, e.y, player.x, player.y) < e.radius + PLAYER_RADIUS,
    );
    if (attacker) {
      player.hp = Math.max(0, player.hp - attacker.damage);
      player.invulnerableUntil = state.elapsed + HIT_INVULNERABILITY_SECONDS;
      if (player.hp <= 0) {
        endRun(state, false);
        return state;
      }
    }
  }

  // 5. AC1: automatic weapon. The cooldown waits at 0 until a target exists.
  state.fireCooldown = Math.max(0, state.fireCooldown - dt);
  if (state.fireCooldown <= 0 && fireVolley(state)) {
    state.fireCooldown = stats.fireInterval;
  }

  // 6. Projectiles move and hit enemies.
  for (const projectile of state.projectiles) {
    projectile.x += projectile.vx * dt;
    projectile.y += projectile.vy * dt;
    projectile.ttl -= dt;
    for (const enemy of state.enemies) {
      if (projectile.remainingHits <= 0) break;
      if (enemy.hp <= 0 || projectile.hitIds.includes(enemy.id)) continue;
      if (distance(projectile.x, projectile.y, enemy.x, enemy.y) < enemy.radius + PROJECTILE_RADIUS) {
        enemy.hp -= projectile.damage;
        enemy.hitAt = state.elapsed;
        projectile.hitIds.push(enemy.id);
        projectile.remainingHits -= 1;
      }
    }
  }
  state.projectiles = state.projectiles.filter((p) => p.ttl > 0 && p.remainingHits > 0);

  // 7. AC1: dead enemies count as kills and drop an XP gem.
  const survivors: Enemy[] = [];
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) {
      state.kills += 1;
      state.gems.push({ id: state.nextId++, x: enemy.x, y: enemy.y, value: GEM_XP });
    } else {
      survivors.push(enemy);
    }
  }
  state.enemies = survivors;

  // 8. Gems inside the pickup radius fly to the player; touching one gives XP.
  const remainingGems: Gem[] = [];
  for (const gem of state.gems) {
    const d = distance(gem.x, gem.y, player.x, player.y);
    if (d <= GEM_COLLECT_DISTANCE) {
      grantXp(state, gem.value);
      continue;
    }
    if (d <= stats.pickupRadius) {
      const move = Math.min(GEM_MAGNET_SPEED * dt, d);
      gem.x += ((player.x - gem.x) / d) * move;
      gem.y += ((player.y - gem.y) / d) * move;
    }
    remainingGems.push(gem);
  }
  state.gems = remainingGems;

  // 9. Surviving the full 30 minutes ends the run as a victory.
  if (state.elapsed >= MAX_RUN_SECONDS) {
    endRun(state, true);
    return state;
  }

  // 10. AC2: level-up pauses the game and offers upgrades.
  openLevelUpIfPending(state);
  return state;
}

/**
 * AC2/AC3: applies the chosen card. If more level-ups are pending, the next
 * choice opens immediately; otherwise the game resumes.
 */
export function chooseUpgrade(state: GameState, choice: OfferId): GameState {
  if (state.status !== 'levelup' || state.offer === null) {
    throw new Error('No upgrade choice is open');
  }
  if (!state.offer.includes(choice)) {
    throw new Error(`"${choice}" is not one of the offered cards`);
  }
  const maxHpBefore = computeStats(state.upgrades).maxHp;
  if (choice === HEAL_CARD_ID) {
    state.player.hp = Math.min(maxHpBefore, state.player.hp + maxHpBefore * HEAL_CARD_FRACTION);
  } else {
    const next = upgradeLevel(state.upgrades, choice) + 1;
    if (next > MAX_UPGRADE_LEVEL) {
      throw new Error(`"${choice}" is already at max level`);
    }
    state.upgrades = { ...state.upgrades, [choice]: next };
    if (choice === 'vitality') {
      const maxHpAfter = computeStats(state.upgrades).maxHp;
      state.player.hp = Math.min(maxHpAfter, state.player.hp + 20);
    }
  }
  state.pendingLevelUps -= 1;
  state.offer = null;
  state.status = 'running';
  openLevelUpIfPending(state);
  return state;
}

export function pauseGame(state: GameState): GameState {
  if (state.status === 'running') state.status = 'paused';
  return state;
}

export function resumeGame(state: GameState): GameState {
  if (state.status === 'paused') {
    state.status = 'running';
    openLevelUpIfPending(state);
  }
  return state;
}
