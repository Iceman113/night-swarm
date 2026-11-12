import { describe, expect, it } from 'vitest';
import {
  RESUME_INVULNERABILITY_SECONDS,
  createGame,
  createSnapshot,
  resumeGame,
  restoreFromSnapshot,
  validateSnapshot,
} from '../src';
import { addEnemy, quietGame, runFor } from './helpers';

describe('AC7 – save and restore a run', () => {
  it('normal: restore keeps level, XP, HP, upgrades, time and kills', () => {
    const state = quietGame();
    state.level = 4;
    state.xp = 3;
    state.kills = 21;
    state.upgrades = { might: 2, magnet: 1 };
    runFor(state, 10);
    state.player.hp = 64;

    const restored = restoreFromSnapshot(createSnapshot(state));
    expect(restored.level).toBe(4);
    expect(restored.xp).toBe(3);
    expect(restored.kills).toBe(21);
    expect(restored.upgrades).toEqual({ might: 2, magnet: 1 });
    expect(restored.elapsed).toBeCloseTo(10);
    expect(restored.player.hp).toBe(64);
  });

  it('edge: enemies are cleared and the player is invulnerable for 3 s', () => {
    const state = quietGame();
    addEnemy(state, 50, 0);
    state.elapsed = 100;
    const restored = restoreFromSnapshot(createSnapshot(state));
    expect(restored.enemies).toHaveLength(0);
    expect(restored.projectiles).toHaveLength(0);
    expect(restored.player.invulnerableUntil).toBe(100 + RESUME_INVULNERABILITY_SECONDS);
  });

  it('edge: a run restored with a pending level-up opens the choice on resume', () => {
    const state = quietGame();
    state.pendingLevelUps = 1;
    const restored = restoreFromSnapshot(createSnapshot(state));
    expect(restored.status).toBe('paused');
    resumeGame(restored);
    expect(restored.status).toBe('levelup');
    expect(restored.offer).toHaveLength(3);
  });

  it('invalid: a finished run cannot be saved', () => {
    const state = createGame(1);
    state.status = 'gameover';
    expect(() => createSnapshot(state)).toThrow();
  });
});

describe('AC7 – snapshot validation (server side)', () => {
  const valid = {
    version: 1,
    level: 3,
    xp: 4,
    hp: 80,
    upgrades: { might: 1, haste: 1 },
    elapsed: 75.5,
    kills: 30,
    pendingLevelUps: 0,
    rngState: 12345,
  };

  it('normal: accepts a valid snapshot', () => {
    expect(validateSnapshot(valid).ok).toBe(true);
  });

  it('round-trips a real snapshot', () => {
    const state = createGame(5);
    state.player.hp = 1e9;
    runFor(state, 30);
    state.player.hp = 50;
    expect(validateSnapshot(JSON.parse(JSON.stringify(createSnapshot(state)))).ok).toBe(true);
  });

  it.each([
    ['unknown upgrade', { ...valid, upgrades: { laser: 1 } }],
    ['upgrade above max', { ...valid, upgrades: { might: 6 } }],
    ['xp at the threshold', { ...valid, xp: 15 }],
    ['hp above max', { ...valid, hp: 500 }],
    ['hp of 0 (dead run)', { ...valid, hp: 0 }],
    ['elapsed at the limit', { ...valid, elapsed: 1800 }],
    ['implausible kills', { ...valid, kills: 10000 }],
    ['wrong version', { ...valid, version: 2 }],
    ['string', 'hello'],
  ])('invalid: rejects %s', (_label, body) => {
    expect(validateSnapshot(body).ok).toBe(false);
  });
});
