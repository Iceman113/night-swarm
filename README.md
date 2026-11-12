# Night Swarm

A Vampire Survivors-style browser game. You move, your weapon fires on its own, enemies keep coming, and every level-up lets you pick an upgrade. Registered players get a global leaderboard, a personal best and runs that survive a page reload.

- **Specification and acceptance criteria:** [SPECIFICATION.md](SPECIFICATION.md)
- **Test plan (AC → test mapping):** [docs/TESTING.md](docs/TESTING.md)
- **AI usage and decision cases:** [docs/AI_USAGE.md](docs/AI_USAGE.md)
- **Rules for AI coding agents:** [AGENTS.md](AGENTS.md)

## Architecture

```
night-swarm/
├── shared/   Pure TypeScript game rules (no DOM, no I/O) – used by BOTH client and server
│   └── src/  engine.ts (simulation), leveling.ts, upgrades.ts, score.ts, snapshot.ts, rng.ts
├── server/   Node.js + Express 5 REST API, SQLite (better-sqlite3), JWT auth
│   └── src/  app.ts, routes/*, repositories.ts (all SQL), db.ts (migrations), auth.ts
└── client/   React 18 + Vite, HTML5 Canvas rendering
    └── src/  components/*, game/renderer.ts, game/input.ts, api.ts
```

- The **game simulation runs in the browser** with a fixed 60 Hz timestep (`shared/src/engine.ts`). React only draws overlays (HUD, level-up, pause, game over). The canvas is redrawn every animation frame.
- All randomness goes through a **seeded RNG**, so a run can be replayed exactly in tests.
- The **server re-validates** everything the client sends (score plausibility in AC5, run snapshots in AC7). It uses the same rule functions from `shared/`, so client and server cannot disagree.
- Database migrations are versioned with `PRAGMA user_version` (`server/src/db.ts`), so existing data is kept when the schema changes.

### REST API

| Method & path | Auth | Purpose | AC |
|---|---|---|---|
| `POST /api/auth/register` | – | Create account → `201 {token,user}`, `400`, `409` | 8 |
| `POST /api/auth/login` | – | Log in → `200 {token,user}`, `401` | 8 |
| `GET /api/me` | player | Current user + personal best | 6 |
| `GET /api/leaderboard` | – | Top 10 | 6 |
| `POST /api/scores` | player | Submit a finished run → `201`, `400`, `401` | 4, 5 |
| `DELETE /api/scores/:id` | admin | Remove an entry → `204`, `403`, `404` | 8 |
| `GET /api/runs/current` | player | Saved run → `200` or `404` | 7 |
| `PUT /api/runs/current` | player | Save or overwrite the run → `200`, `400` | 7 |
| `DELETE /api/runs/current` | player | Discard the saved run → `204` | 7 |

## Setup

Requirements: **Node.js 22 or newer** (an LTS version is recommended) and npm.

```bash
npm install
```

`better-sqlite3` downloads a prebuilt binary for your Node version. If no binary exists for your Node version, the install tries to compile one, which on Windows needs the "Desktop development with C++" workload of the Visual Studio Build Tools.

**Troubleshooting – "Request failed (500)" or "Cannot reach the game server" when registering:** the API did not start. Look for red `[server]` lines in the terminal. `Could not locate the bindings file` means the SQLite binary is missing. Run `npm rebuild better-sqlite3`; if that fails, switch to a Node LTS version and run `npm install` again.

Optional configuration: copy `server/.env.example` to `server/.env` and edit it. Setting `ADMIN_USERNAME` and `ADMIN_PASSWORD` creates or promotes an admin account when the server starts. Without `.env`, the server uses a development JWT secret and has no admin.

## Running

**Development** (API on :3001, Vite dev server with hot reload on :5173):

```bash
npm run dev
```

Open http://localhost:5173.

**Production-like** (one server on :3001 serves both the API and the built React app):

```bash
npm run build
npm start
```

Open http://localhost:3001.

The SQLite database is created at `server/data/night-swarm.db`. Delete this file to start with an empty leaderboard.

## Tests

```bash
npm test             # all packages: shared → server → client
npm run typecheck    # TypeScript strict-mode check of all packages
npm test -w shared   # just the game rules
npm test -w server   # just the API (in-memory SQLite, no server needed)
npm test -w client   # just the React components (jsdom)
```

[docs/TESTING.md](docs/TESTING.md) maps every acceptance criterion to its automated tests and lists the manual checks.

## Controls

| Action | Keys |
|---|---|
| Move | WASD / arrow keys (touch: drag anywhere) |
| Pause / resume | Esc or P (also pauses automatically when the tab is hidden) |
| Pick an upgrade | Click, or 1 / 2 / 3 |
