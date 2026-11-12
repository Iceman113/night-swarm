import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';
import { hashPassword } from './auth';
import type { AppContext } from './context';
import { openDatabase, type Db } from './db';
import { createUser, findUserByUsername, setUserRole, systemClock } from './repositories';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Load server/.env if present (Node ≥ 20.12 built-in, no dotenv needed).
const envFile = path.join(serverDir, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const PORT = Number(process.env.PORT ?? 3001);
const DATABASE_FILE = path.resolve(serverDir, process.env.DATABASE_FILE ?? 'data/night-swarm.db');
let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  JWT_SECRET = 'dev-only-secret-change-me';
  console.warn('⚠ JWT_SECRET is not set – using an insecure development secret.');
}

/** Creates the admin account from ADMIN_USERNAME / ADMIN_PASSWORD, or promotes it. */
function ensureAdmin(db: Db, rounds: number): void {
  const username = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password) return;
  const existing = findUserByUsername(db, username);
  if (!existing) {
    createUser(db, username, hashPassword(password, rounds), 'admin', systemClock);
    console.log(`Created admin account "${username}"`);
  } else if (existing.role !== 'admin') {
    setUserRole(db, existing.id, 'admin');
    console.log(`Promoted "${username}" to admin`);
  }
}

const ctx: AppContext = {
  db: openDatabase(DATABASE_FILE),
  jwtSecret: JWT_SECRET,
  bcryptRounds: 10,
  clock: systemClock,
};
ensureAdmin(ctx.db, ctx.bcryptRounds);

const app = createApp(ctx, { staticDir: path.resolve(serverDir, '../client/dist') });
app.listen(PORT, () => {
  console.log(`Night Swarm API listening on http://localhost:${PORT}`);
  console.log(`Database: ${DATABASE_FILE}`);
});
