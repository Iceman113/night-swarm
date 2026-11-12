import { describe, expect, it } from 'vitest';
import {
  HEAL_CARD_ID,
  MAX_RUN_SECONDS,
  MAX_SPAWN_RATE,
  MAX_UPGRADE_LEVEL,
  UPGRADE_IDS,
  chooseUpgrade,
  createGame,
  currentScore,
  grantXp,
  pauseGame,
  resumeGame,
  spawnRate,
  step,
  NO_INPUT,
} from '../src';
import { addEnemy, quietGame, runFor } from './helpers';

describe('AC1 – core loop', () => {
  it('movement: WASD input moves the player at its move speed', () => {
    const state = quietGame();
    runFor(state, 1, { dx: 1, dy: 0 });
    expect(state.player.x).toBeCloseTo(160, 0);
    expect(state.player.y).toBe(0);
  });

  it('movement: diagonal input is not faster than straight input', () => {
    const state = quietGame();
    runFor(state, 1, { dx: 1, dy: 1 });
    expect(Math.hypot(state.player.x, state.player.y)).toBeCloseTo(160, 0);
  });

  it('auto-fire: with no input the weapon fires at the nearest enemy every 1.0 s', () => {
    const state = quietGame();
    addEnemy(state, 300, 0, { speed: 0, hp: 1e6, maxHp: 1e6 }); // farther
    const near = addEnemy(state, 0, 150, { speed: 0, hp: 1e6, maxHp: 1e6 });

    const shots: { t: number; vx: number; vy: number }[] = [];
    const seen = new Set<number>();
    runFor(state, 3.5, NO_INPUT, (s) => {
      for (const p of s.projectiles) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          shots.push({ t: s.elapsed, vx: p.vx, vy: p.vy });
        }
      }
    });

    expect(shots).toHaveLength(4); // t ≈ 0, 1, 2, 3
    for (let i = 1; i < shots.length; i++) {
      expect(shots[i].t - shots[i - 1].t).toBeCloseTo(1, 1);
    }
    // every shot flies towards the nearer enemy (straight down, +y)
    for (const shot of shots) {
      expect(shot.vx).toBeCloseTo(0);
      expect(shot.vy).toBeGreaterThan(0);
    }
    expect(near.hp).toBeLessThan(1e6);
  });

  it('auto-fire: no enemy → no projectile, and it fires as soon as one appears', () => {
    const state = quietGame();
    runFor(state, 2);
    expect(state.projectiles).toHaveLength(0);
    addEnemy(state, 100, 0, { speed: 0 });
    runFor(state, 1 / 60);
    expect(state.projectiles).toHaveLength(1);
  });

  it('a killed enemy drops a gem, and picking it up adds exactly 1 XP', () => {
    const state = quietGame();
    addEnemy(state, 120, 0, { speed: 0, hp: 5, maxHp: 5 });
    runFor(state, 1);
    expect(state.kills).toBe(1);
    expect(state.enemies).toHaveLength(0);
    expect(state.gems).toHaveLength(1);
    expect(state.xp).toBe(0); // gem is outside the pickup radius

    runFor(state, 1, { dx: 1, dy: 0 }); // walk to the gem
    expect(state.gems).toHaveLength(0);
    expect(state.xp).toBe(1);
  });

  it('contact damage is limited by the hit invulnerability window', () => {
    const state = quietGame();
    addEnemy(state, 0, 0, { speed: 0, hp: 1e6, maxHp: 1e6, damage: 10 });
    runFor(state, 0.25);
    expect(state.player.hp).toBe(90); // one hit, then 0.5 s invulnerable
  });
});

describe('AC2 – level-up pauses the game', () => {
  it('normal: reaching the threshold opens a choice of 3 different cards and freezes time', () => {
    const state = quietGame();
    grantXp(state, 5);
    step(state, NO_INPUT, 1 / 60);
    expect(state.status).toBe('levelup');
    expect(state.offer).toHaveLength(3);
    expect(new Set(state.offer).size).toBe(3);

    const frozenAt = state.elapsed;
    runFor(state, 2);
    expect(state.elapsed).toBe(frozenAt);
  });

  it('normal: picking a card applies it and resumes the game', () => {
    const state = quietGame();
    grantXp(state, 5);
    step(state, NO_INPUT, 1 / 60);
    const pick = state.offer![0];
    chooseUpgrade(state, pick);
    expect(state.status).toBe('running');
    expect(state.upgrades[pick as keyof typeof state.upgrades]).toBe(1);
  });

  it('edge: two thresholds crossed at once → two choices one after another', () => {
    const state = quietGame();
    grantXp(state, 20); // level 1 → 3
    step(state, NO_INPUT, 1 / 60);
    expect(state.level).toBe(3);
    expect(state.xp).toBe(5);
    expect(state.status).toBe('levelup');

    chooseUpgrade(state, state.offer![0]);
    expect(state.status).toBe('levelup'); // second choice opens immediately
    chooseUpgrade(state, state.offer![0]);
    expect(state.status).toBe('running');
    expect(state.pendingLevelUps).toBe(0);
  });

  it('invalid: choosing a card that was not offered is rejected', () => {
    const state = quietGame();
    grantXp(state, 5);
    step(state, NO_INPUT, 1 / 60);
    const notOffered = UPGRADE_IDS.find((id) => !state.offer!.includes(id))!;
    expect(() => chooseUpgrade(state, notOffered)).toThrow();
    expect(state.status).toBe('levelup');
  });

  it('invalid: choosing when no level-up is open is rejected', () => {
    const state = quietGame();
    expect(() => chooseUpgrade(state, 'might')).toThrow('No upgrade choice is open');
  });
});

describe('AC3 – Heal card', () => {
  it('heals 30% of max HP without exceeding it', () => {
    const state = quietGame();
    state.upgrades = Object.fromEntries(UPGRADE_IDS.map((id) => [id, MAX_UPGRADE_LEVEL]));
    state.player.hp = 50; // max HP is 200 with vitality 5
    grantXp(state, 5);
    step(state, NO_INPUT, 1 / 60);
    expect(state.offer).toEqual([HEAL_CARD_ID]);
    chooseUpgrade(state, HEAL_CARD_ID);
    expect(state.player.hp).toBe(110);
  });
});

describe('AC4 – game over and score', () => {
  it('HP reaching 0 ends the run and the score follows the formula', () => {
    const state = quietGame();
    state.kills = 7;
    state.elapsed = 42.7;
    state.player.hp = 5;
    addEnemy(state, 0, 0, { speed: 0, damage: 10, hp: 1e6, maxHp: 1e6 });
    step(state, NO_INPUT, 1 / 60);
    expect(state.status).toBe('gameover');
    expect(state.player.hp).toBe(0);
    expect(state.victory).toBe(false);
    expect(currentScore(state)).toBe(7 * 10 + 42);
  });

  it('edge: surviving 1800 s ends the run as a victory', () => {
    const state = quietGame();
    state.elapsed = MAX_RUN_SECONDS - 0.01;
    runFor(state, 1);
    expect(state.status).toBe('gameover');
    expect(state.victory).toBe(true);
    expect(state.elapsed).toBe(MAX_RUN_SECONDS);
  });
});

describe('pause and difficulty', () => {
  it('pause stops time, resume continues', () => {
    const state = quietGame();
    runFor(state, 1);
    pauseGame(state);
    runFor(state, 5);
    expect(state.elapsed).toBeCloseTo(1);
    resumeGame(state);
    runFor(state, 1);
    expect(state.elapsed).toBeCloseTo(2);
  });

  it('spawn rate grows 10% every 30 s and is capped at 5/s', () => {
    expect(spawnRate(0)).toBe(1);
    expect(spawnRate(30)).toBeCloseTo(1.1);
    expect(spawnRate(MAX_RUN_SECONDS)).toBe(MAX_SPAWN_RATE);
  });

  it('a simulated run never spawns more than 5 enemies per second', () => {
    const state = createGame(123);
    state.player.hp = 1e9; // immortal for the test
    runFor(state, 60);
    expect(state.spawned).toBeLessThanOrEqual(MAX_SPAWN_RATE * Math.floor(state.elapsed));
    expect(state.kills).toBeLessThanOrEqual(state.spawned);
  });

  it('the same seed and input produce the same run', () => {
    const a = runFor(createGame(99), 20, { dx: 1, dy: 0.3 });
    const b = runFor(createGame(99), 20, { dx: 1, dy: 0.3 });
    expect(a.kills).toBe(b.kills);
    expect(a.player).toEqual(b.player);
    expect(a.enemies.length).toBe(b.enemies.length);
  });
});
