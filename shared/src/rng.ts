/**
 * Seeded pseudo-random number generator (mulberry32).
 *
 * The game never calls Math.random() directly: every random decision
 * (spawn position, enemy type, upgrade offers) goes through an Rng, so
 * tests can inject a seed and get the same result every time.
 */

/** Returns a float in [0, 1). */
export type Rng = () => number;

/** Advances a mulberry32 state; returns [nextState, value in [0,1)]. */
export function mulberry32Step(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) | 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [next, value];
}

/** Creates a standalone RNG from a seed. */
export function createRng(seed: number): Rng {
  let state = seed | 0;
  return () => {
    const [next, value] = mulberry32Step(state);
    state = next;
    return value;
  };
}

/** Random integer in [0, maxExclusive). */
export function randomInt(rng: Rng, maxExclusive: number): number {
  return Math.floor(rng() * maxExclusive);
}

/** Fisher–Yates shuffle that returns a new array. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** A fresh random seed for a new run (the only place that is not deterministic). */
export function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}
