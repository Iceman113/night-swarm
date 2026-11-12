import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { migrate, openDatabase } from '../src/db';
import { createUser, getLeaderboard, insertScore, systemClock } from '../src/repositories';

/**
 * Regression guard for later schema changes (change request): data written
 * to a database file must survive closing, reopening and re-running migrations.
 */
describe('persistence', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-swarm-'));
  const file = path.join(dir, 'test.db');
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('scores survive reopening the database file', () => {
    const db1 = openDatabase(file);
    const user = createUser(db1, 'keeper', 'hash', 'player', systemClock);
    insertScore(db1, user.id, { score: 120, kills: 10, durationSeconds: 20, level: 3 }, systemClock);
    db1.close();

    const db2 = openDatabase(file);
    migrate(db2); // running migrations again must be a no-op
    expect(getLeaderboard(db2)).toEqual([
      expect.objectContaining({ username: 'keeper', score: 120, kills: 10, durationSeconds: 20, level: 3 }),
    ]);
    db2.close();
  });
});
