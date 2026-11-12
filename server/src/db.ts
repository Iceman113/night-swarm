import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export type Db = Database.Database;

/**
 * Schema migrations, applied in order. `PRAGMA user_version` stores how many
 * have run, so existing data is kept when a new migration is added later
 * (important for the change request: stored data must be preserved).
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT    NOT NULL,
    role          TEXT    NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
    created_at    TEXT    NOT NULL
  );

  CREATE TABLE scores (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    score            INTEGER NOT NULL,
    kills            INTEGER NOT NULL,
    duration_seconds INTEGER NOT NULL,
    level            INTEGER NOT NULL,
    created_at       TEXT    NOT NULL
  );
  CREATE INDEX idx_scores_ranking ON scores (score DESC, created_at ASC, id ASC);
  CREATE INDEX idx_scores_user ON scores (user_id);

  CREATE TABLE saved_runs (
    user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    snapshot   TEXT    NOT NULL,
    updated_at TEXT    NOT NULL
  );
  `,
];

export function migrate(db: Db): void {
  const current = db.pragma('user_version', { simple: true }) as number;
  for (let i = current; i < MIGRATIONS.length; i++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[i]);
      db.pragma(`user_version = ${i + 1}`);
    })();
  }
}

/** Opens (and creates if needed) the database. Use ':memory:' in tests. */
export function openDatabase(file: string): Db {
  if (file !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  }
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}
