# AGENTS.md – rules for AI coding agents

This file is read by AI coding tools (Claude Code, Copilot, Gemini/Antigravity, Codex). Follow it for every change.

## Project in one paragraph

Night Swarm is a Vampire Survivors-style game in an npm-workspaces monorepo. `shared/` holds the pure TypeScript game rules: no DOM and no I/O. `server/` is an Express 5 + SQLite REST API. `client/` is React 18 + Vite with Canvas rendering. The acceptance criteria in `SPECIFICATION.md` (AC1–AC8) are the source of truth.

## Commands

| Task | Command |
|---|---|
| Install | `npm install` |
| Run (dev) | `npm run dev` → http://localhost:5173 |
| All tests | `npm test` |
| One package | `npm test -w shared` / `-w server` / `-w client` |
| Type check | `npm run typecheck` |

A change is **done** only when `npm test` and `npm run typecheck` both pass.

## Where code goes

- **Game rules** (XP, upgrades, scoring, validation, simulation) go **only** in `shared/src/`. The client and server import them from `@night-swarm/shared`, so never duplicate a rule in the client or server.
- **SQL** goes **only** in `server/src/repositories.ts`. Route handlers call repository functions.
- **Schema changes** are a **new entry appended** to `MIGRATIONS` in `server/src/db.ts`. Never edit an existing migration, because stored data must survive upgrades.
- **Constants** that appear in the spec (thresholds, limits, rates) live in `shared/src/constants.ts` with an `ACn` comment.
- **API types** shared by client and server live in `shared/src/api-types.ts`.

## Rules

1. **No `Math.random()` in `shared/`** except `randomSeed()`. Use the injected `Rng` or `stateRng(state)` so tests are deterministic.
2. **The simulation is frame-rate independent.** Only `step(state, input, TICK_SECONDS)` advances time, and timers are measured in game seconds (`state.elapsed`), never wall-clock time.
3. **The server never trusts the client.** Every request body is validated (see `validateScoreSubmission` and `validateSnapshot`). Invalid input returns `400` with `{ error, details }`, a missing or invalid token returns `401`, and the wrong role returns `403`.
4. **Every rule change needs a test** in the matching package. Tests are tagged with their acceptance criterion in the `describe`/`it` name (e.g. `describe('AC5 – …')`). Cover the normal case, edge cases and invalid input.
5. When a change affects an acceptance criterion, update `SPECIFICATION.md` (max 4,000 characters) and the AC → test table in `docs/TESTING.md` **in the same change**.
6. Keep TypeScript `strict`. Do not use `any` and do not add `// @ts-ignore`.
7. Do not add new dependencies without a stated reason in the commit message.

## Test helpers

- `shared/test/helpers.ts`: `quietGame()` returns a game with spawning switched off, `addEnemy()` places a controlled enemy, and `runFor(state, seconds, input)` runs the fixed-timestep loop.
- `server/test/helpers.ts`: `createTestEnv()` creates an app with an in-memory database and a controllable clock (`tick(ms)`). It also provides `registerPlayer()`, `createAdmin()` and `scoreBody(kills, seconds)`.
- `client/src/test/utils.tsx`: `renderWithAuth(ui, user)` renders a component as a given user, and `mockFetch(handler)` fakes API responses.
