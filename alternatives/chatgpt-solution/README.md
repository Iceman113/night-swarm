# ChatGPT solution (for comparison only)

An alternative implementation of the same SPECIFICATION.md, generated with ChatGPT and added unchanged from `night-swarm_by_gpt.zip`. It is not part of the main application and is not built or tested by the root `npm` scripts.

The comparison with the main solution is in [docs/AI_COMPARISON.md](../../docs/AI_COMPARISON.md).

---

# Night Swarm

A browser survival game built from the supplied specification: React + TypeScript + Vite canvas client, Express REST API, SQLite persistence, JWT authentication, deterministic pure game rules, and Vitest unit tests.

## Requirements
- Node.js 20+
- npm

## Run locally
```bash
npm install
npm run dev
```
Open http://localhost:5173. The API runs on http://localhost:3001 and creates `night-swarm.sqlite` in the project directory.

## Production build
```bash
npm run build
```
The frontend build is emitted to `dist/`. The API is run separately with `npx tsx server/index.ts` (or compile it with your preferred server build pipeline).

## Tests
```bash
npm test
```

## Accounts
Register from the game UI. Usernames must be 3–16 characters (`A-Z`, `a-z`, digits, underscore), passwords at least 8 characters.

To create an admin, register normally, then promote the user in SQLite:
```sql
UPDATE users SET role='admin' WHERE username='your_username';
```
Set `JWT_SECRET` to a long random value before deployment. Set `DB_PATH` to choose a persistent SQLite location.

## Controls
- Move: WASD or arrow keys
- Pause/resume: Escape
- Weapon fires automatically at the nearest enemy

## Notes / limitations
- The browser client is authoritative for gameplay; the server validates score plausibility but cannot fully prevent client-side cheating, as stated in the specification.
- Saved runs preserve level, XP, HP, upgrades, elapsed time and kills. Enemy positions are intentionally cleared on resume and the player receives 3 seconds of invulnerability.
- This starter uses a local SQLite file and is intended to be deployed with persistent disk storage.
