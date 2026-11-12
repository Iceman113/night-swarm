import {
  NO_INPUT,
  TICK_SECONDS,
  createGame,
  makeEnemy,
  step,
  type Enemy,
  type EnemyKind,
  type GameState,
  type InputState,
} from '../src';

/** A game with automatic spawning switched off, so tests control every enemy. */
export function quietGame(seed = 42): GameState {
  const state = createGame(seed);
  state.spawningEnabled = false;
  return state;
}

/** Adds an enemy; `overrides` lets a test make it stationary or very tough. */
export function addEnemy(
  state: GameState,
  x: number,
  y: number,
  overrides: Partial<Enemy> = {},
  kind: EnemyKind = 'bat',
): Enemy {
  const enemy = { ...makeEnemy(state, kind, x, y), ...overrides };
  state.enemies.push(enemy);
  return enemy;
}

/** Runs the fixed-timestep loop for `seconds` of game time. */
export function runFor(
  state: GameState,
  seconds: number,
  input: InputState = NO_INPUT,
  onTick?: (s: GameState) => void,
): GameState {
  const ticks = Math.round(seconds / TICK_SECONDS);
  for (let i = 0; i < ticks; i++) {
    step(state, input, TICK_SECONDS);
    onTick?.(state);
  }
  return state;
}
