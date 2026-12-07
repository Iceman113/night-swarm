/**
 * Extra edge cases for the game rules. Each describe block names the
 * acceptance criterion it extends.
 */
import { describe, expect, it } from 'vitest';
import {
  DESPAWN_DISTANCE,
  MAX_UPGRADE_LEVEL,
  NO_INPUT,
  SPAWN_DISTANCE,
  TICK_SECONDS,
  UPGRADE_IDS,
  addXp,
  chooseUpgrade,
  computeScore,
  createGame,
  createRng,
  createSnapshot,
  currentScore,
  grantXp,
  offerUpgrades,
  pauseGame,
  restoreFromSnapshot,
  resumeGame,
  step,
  validateScoreSubmission,
  validateSnapshot,
  type GameState,
  type InputState,
} from '../src';
import { addEnemy, quietGame, runFor } from './helpers';

/** Runs the loop and always picks the first card, so long runs never stall on a level-up. */
function autoplay(state: GameState, seconds: number, input: InputState = NO_INPUT): GameState {
  const ticks = Math.round(seconds / TICK_SECONDS);
  for (let i = 0; i < ticks && state.status !== 'gameover'; i++) {
    if (state.status === 'levelup') chooseUpgrade(state, state.offer![0]);
    step(state, input, TICK_SECONDS);
  }
  return state;
}

const distanceToPlayer = (state: GameState, x: number, y: number) =>
  Math.hypot(x - state.player.x, y - state.player.y);

describe('AC1 edge cases – movement and weapon', () => {
  it('oversized input (dx = 5) is normalised: no speed hack', () => {
    const state = quietGame();
    runFor(state, 1, { dx: 5, dy: 0 });
    expect(state.player.x).toBeCloseTo(160, 0);
  });

  it('opposite keys cancel out (left + right = no movement)', () => {
    const state = quietGame();
    runFor(state, 1, { dx: 0, dy: 0 });
    expect(state.player).toMatchObject({ x: 0, y: 0 });
  });

  it('multishot with a single enemy: every projectile targets that enemy', () => {
    const state = quietGame();
    state.upgrades = { multishot: 2 }; // 3 projectiles
    addEnemy(state, 0, -200, { speed: 0, hp: 1e6, maxHp: 1e6 });
    step(state, NO_INPUT, TICK_SECONDS);
    expect(state.projectiles).toHaveLength(3);
    for (const p of state.projectiles) {
      expect(p.vx).toBeCloseTo(0);
      expect(p.vy).toBeLessThan(0);
    }
  });

  it('pierce 1: one projectile kills two enemies standing in a line', () => {
    const state = quietGame();
    state.upgrades = { pierce: 1 };
    addEnemy(state, 100, 0, { speed: 0, hp: 5, maxHp: 5 });
    addEnemy(state, 140, 0, { speed: 0, hp: 5, maxHp: 5 });
    runFor(state, 0.5); // only the first volley has fired
    expect(state.kills).toBe(2);
  });

  it('without pierce the same first volley kills only one of them', () => {
    const state = quietGame();
    addEnemy(state, 100, 0, { speed: 0, hp: 5, maxHp: 5 });
    addEnemy(state, 140, 0, { speed: 0, hp: 5, maxHp: 5 });
    runFor(state, 0.5);
    expect(state.kills).toBe(1);
  });

  it('a projectile never damages the same enemy twice', () => {
    const state = quietGame();
    state.upgrades = { pierce: 3 };
    const enemy = addEnemy(state, 60, 0, { speed: 0, hp: 1000, maxHp: 1000 });
    runFor(state, 0.5);
    expect(enemy.hp).toBe(1000 - 10); // one hit of 10 damage, not one per tick
  });

  it('a gem inside the pickup radius flies to the player without moving', () => {
    const state = quietGame();
    state.gems.push({ id: 900, x: 60, y: 0, value: 1 }); // radius is 80
    runFor(state, 1);
    expect(state.gems).toHaveLength(0);
    expect(state.xp).toBe(1);
  });

  it('a gem just outside the pickup radius stays put', () => {
    const state = quietGame();
    state.gems.push({ id: 901, x: 81, y: 0, value: 1 });
    runFor(state, 1);
    expect(state.gems).toEqual([{ id: 901, x: 81, y: 0, value: 1 }]);
    expect(state.xp).toBe(0);
  });

  it('an enemy left far behind is moved back to the spawn ring, not counted as a kill', () => {
    const state = quietGame();
    addEnemy(state, DESPAWN_DISTANCE + 500, 0, { speed: 0 });
    step(state, NO_INPUT, TICK_SECONDS);
    expect(state.enemies).toHaveLength(1);
    expect(distanceToPlayer(state, state.enemies[0].x, state.enemies[0].y)).toBeCloseTo(SPAWN_DISTANCE, 5);
    expect(state.kills).toBe(0);
  });
});

describe('AC2/AC4 edge cases – HP boundaries and invulnerability', () => {
  it('damage equal to the remaining HP ends the run at exactly 0 HP', () => {
    const state = quietGame();
    state.player.hp = 10;
    addEnemy(state, 0, 0, { speed: 0, damage: 10, hp: 1e6, maxHp: 1e6 });
    step(state, NO_INPUT, TICK_SECONDS);
    expect(state.status).toBe('gameover');
    expect(state.player.hp).toBe(0);
  });

  it('one HP more and the player survives with 1 HP', () => {
    const state = quietGame();
    state.player.hp = 11;
    addEnemy(state, 0, 0, { speed: 0, damage: 10, hp: 1e6, maxHp: 1e6 });
    step(state, NO_INPUT, TICK_SECONDS);
    expect(state.status).toBe('running');
    expect(state.player.hp).toBe(1);
  });

  it('dying and levelling up in the same tick: game over wins, no upgrade dialog', () => {
    const state = quietGame();
    grantXp(state, 5); // a level-up is pending
    state.player.hp = 5;
    addEnemy(state, 0, 0, { speed: 0, damage: 10, hp: 1e6, maxHp: 1e6 });
    step(state, NO_INPUT, TICK_SECONDS);
    expect(state.status).toBe('gameover');
    expect(state.offer).toBeNull();
  });

  it('AC7: after resuming a save, contact does no damage for 3 s, then it does', () => {
    const saved = quietGame();
    saved.elapsed = 100;
    const state = restoreFromSnapshot(createSnapshot(saved));
    state.spawningEnabled = false;
    resumeGame(state);
    addEnemy(state, 0, 0, { speed: 0, damage: 10, hp: 1e6, maxHp: 1e6 });
    runFor(state, 2.9);
    expect(state.player.hp).toBe(100);
    runFor(state, 0.2);
    expect(state.player.hp).toBe(90);
  });
});

describe('AC2 edge cases – XP and level-up flow', () => {
  it('adding 0 XP changes nothing', () => {
    expect(addXp(3, 7, 0)).toEqual({ level: 3, xp: 7, levelsGained: 0 });
  });

  it('crossing three thresholds exactly: 30 XP at level 1 → level 4 with 0 XP', () => {
    // 5 (1→2) + 10 (2→3) + 15 (3→4) = 30
    expect(addXp(1, 0, 30)).toEqual({ level: 4, xp: 0, levelsGained: 3 });
  });

  it('three level-ups at once give three choices one after another', () => {
    const state = quietGame();
    grantXp(state, 30);
    step(state, NO_INPUT, TICK_SECONDS);
    for (let i = 0; i < 3; i++) {
      expect(state.status).toBe('levelup');
      chooseUpgrade(state, state.offer![0]);
    }
    expect(state.status).toBe('running');
    expect(Object.values(state.upgrades).reduce((a, b) => a + (b ?? 0), 0)).toBe(3);
  });

  it('XP gained while paused opens the choice only after resuming', () => {
    const state = quietGame();
    pauseGame(state);
    grantXp(state, 5);
    runFor(state, 1);
    expect(state.status).toBe('paused');
    expect(state.offer).toBeNull();
    resumeGame(state);
    expect(state.status).toBe('levelup');
  });

  it('Escape during a level-up does not pause or skip the choice', () => {
    const state = quietGame();
    grantXp(state, 5);
    step(state, NO_INPUT, TICK_SECONDS);
    pauseGame(state); // only pauses a running game
    expect(state.status).toBe('levelup');
  });
});

describe('AC3 edge cases – upgrades and Heal', () => {
  const allAtMaxExcept = (...ids: string[]) =>
    Object.fromEntries(UPGRADE_IDS.map((id) => [id, ids.includes(id) ? 0 : MAX_UPGRADE_LEVEL]));

  it('exactly 3 eligible upgrades → exactly those 3 are offered', () => {
    const offer = offerUpgrades(allAtMaxExcept('haste', 'magnet', 'pierce'), createRng(3));
    expect([...offer].sort()).toEqual(['haste', 'magnet', 'pierce']);
  });

  it('exactly 1 eligible upgrade → a single card, not Heal', () => {
    expect(offerUpgrades(allAtMaxExcept('swiftness'), createRng(3))).toEqual(['swiftness']);
  });

  it('an upgrade at level 4 is still offered (max is 5)', () => {
    const levels = { ...allAtMaxExcept('might'), might: MAX_UPGRADE_LEVEL - 1 };
    expect(offerUpgrades(levels, createRng(1))).toEqual(['might']);
  });

  it('Heal at full HP keeps HP at the maximum', () => {
    const state = quietGame();
    state.status = 'levelup';
    state.pendingLevelUps = 1;
    state.offer = ['heal'];
    chooseUpgrade(state, 'heal');
    expect(state.player.hp).toBe(100);
  });

  it('Vitality at full HP raises max HP to 120 and heals to 120', () => {
    const state = quietGame();
    state.status = 'levelup';
    state.pendingLevelUps = 1;
    state.offer = ['vitality'];
    chooseUpgrade(state, 'vitality');
    expect(state.player.hp).toBe(120);
  });

  it('a forged offer of a max-level upgrade is refused', () => {
    const state = quietGame();
    state.upgrades = { might: MAX_UPGRADE_LEVEL };
    state.status = 'levelup';
    state.pendingLevelUps = 1;
    state.offer = ['might'];
    expect(() => chooseUpgrade(state, 'might')).toThrow('already at max level');
    expect(state.upgrades.might).toBe(MAX_UPGRADE_LEVEL);
  });
});

describe('AC4/AC5 edge cases – score boundaries', () => {
  it('dying in the first second scores 0', () => {
    expect(computeScore(0, 0.99)).toBe(0);
  });

  it('the smallest valid submission (0 kills, 0 s, level 1) is accepted', () => {
    expect(validateScoreSubmission({ score: 0, kills: 0, durationSeconds: 0, level: 1 }).ok).toBe(true);
  });

  it.each([
    ['fractional level', { score: 0, kills: 0, durationSeconds: 0, level: 2.5 }],
    ['NaN score', { score: NaN, kills: 0, durationSeconds: 0, level: 1 }],
    ['Infinity duration', { score: 0, kills: 0, durationSeconds: Infinity, level: 1 }],
    ['huge kill count', { score: 1e21 + 1800, kills: 1e20, durationSeconds: 1800, level: 1 }],
    ['boolean kills', { score: 0, kills: false, durationSeconds: 0, level: 1 }],
  ])('rejects %s', (_label, body) => {
    expect(validateScoreSubmission(body).ok).toBe(false);
  });

  it('every real simulated run produces a score the server accepts (5 seeds × 90 s)', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const state = createGame(seed);
      state.player.hp = 1e9; // survive the whole simulation
      autoplay(state, 90, { dx: 1, dy: 0.5 });
      const submission = {
        score: currentScore(state),
        kills: state.kills,
        durationSeconds: Math.floor(state.elapsed),
        level: state.level,
      };
      expect(validateScoreSubmission(submission), `seed ${seed}`).toEqual({ ok: true, value: submission });
    }
  });
});

describe('AC7 edge cases – snapshots', () => {
  const base = {
    version: 1,
    level: 3,
    xp: 4,
    hp: 80,
    upgrades: {},
    elapsed: 75.5,
    kills: 30,
    pendingLevelUps: 0,
    rngState: 1,
  };

  it.each([
    ['HP exactly at max with Vitality 5 (200)', { upgrades: { vitality: 5 }, hp: 200 }],
    ['fractional HP', { hp: 33.3 }],
    ['XP one below the threshold', { xp: 14 }],
    ['elapsed just under 30 minutes', { elapsed: 1799.99 }],
    ['kills exactly at the plausibility limit (5 × 76)', { kills: 380 }],
    ['no upgrades at all', { upgrades: {} }],
  ])('accepts %s', (_label, patch) => {
    expect(validateSnapshot({ ...base, ...patch }).ok).toBe(true);
  });

  it.each([
    ['HP just over max with Vitality 5', { upgrades: { vitality: 5 }, hp: 200.5 }],
    ['kills one over the limit', { kills: 381 }],
    ['negative pending level-ups', { pendingLevelUps: -1 }],
    ['level 0', { level: 0 }],
    ['negative elapsed', { elapsed: -1 }],
    ['upgrades as an array', { upgrades: ['might'] }],
    ['missing rngState', { rngState: undefined }],
  ])('rejects %s', (_label, patch) => {
    expect(validateSnapshot({ ...base, ...patch }).ok).toBe(false);
  });

  it('a snapshot of a real 60 s run passes server validation', () => {
    const state = createGame(11);
    state.player.hp = 1e9;
    autoplay(state, 60);
    state.player.hp = 50;
    expect(validateSnapshot(JSON.parse(JSON.stringify(createSnapshot(state)))).ok).toBe(true);
  });

  it('restoring the same save twice gives identical runs (deterministic resume)', () => {
    const saved = createGame(21);
    saved.player.hp = 1e9;
    autoplay(saved, 20);
    saved.player.hp = 80;
    const snapshot = createSnapshot(saved);
    const runs = [restoreFromSnapshot(snapshot), restoreFromSnapshot(snapshot)].map((s) => {
      resumeGame(s);
      s.player.hp = 1e9;
      return autoplay(s, 15, { dx: -1, dy: 0 });
    });
    expect(runs[0].kills).toBe(runs[1].kills);
    expect(runs[0].player).toEqual(runs[1].player);
    expect(runs[0].rngState).toBe(runs[1].rngState);
  });
});
