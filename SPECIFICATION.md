# Night Swarm – Specification

## Objective

A browser survival game in the style of Vampire Survivors. The player moves, the weapon fires automatically, enemies keep spawning, and kills drop XP. Each level-up lets the player pick an upgrade. Registered players can save runs and appear on a global leaderboard.

**Architecture:** React + TypeScript (Vite, HTML5 Canvas) frontend; Node.js + Express REST backend with SQLite; JWT auth. The game rules live in a pure TS module with a seeded RNG, so unit tests (Vitest) are deterministic. API tests use Supertest.

## Roles

- **Guest:** plays and views the leaderboard. No scores are saved.
- **Player:** registered user who submits scores, sees their personal best and resumes saved runs.
- **Admin:** can delete invalid leaderboard entries.

## Main scenarios

1. Register or log in, start a run, survive, level up, die, see the score and leaderboard.
2. Reload the page during a run and continue it.
3. A guest plays without saving.
4. An admin removes a suspicious score.

## Acceptance criteria

1. **Core loop:** Player moves with WASD/arrow keys. With no input, the weapon fires at the nearest enemy every 1.0 s. A killed enemy drops an XP gem, and picking it up adds 1 XP. _(unit + manual)_
2. **Level-up:** At XP >= 5 x level, the game pauses and shows 3 different upgrade cards. Picking one resumes the game. Extra XP carries over (7 XP at level 1 -> level 2 with 2 XP). If several thresholds are crossed at once, the choices appear one after another. _(unit)_
3. **Upgrade limits:** An upgrade at its maximum level 5 is never offered. If fewer than 3 upgrades are eligible, only those are shown. If none are, a "Heal 30%" card appears. _(unit)_
4. **Score:** When HP hits 0, the game-over screen shows score = kills x 10 + whole seconds survived. A logged-in player's score is submitted automatically. _(unit + API)_
5. **Invalid score:** `POST /api/scores` returns **400** and stores nothing if the score != kills x 10 + seconds, any value is negative or not an integer, duration > 1800 s, or kills > 5 x duration. A missing or invalid token returns **401**. _(API)_
6. **Leaderboard:** `GET /api/leaderboard` returns the top 10, highest score first. Ties go to the earlier submission. The personal best changes only when a new score is higher. With 0 entries it returns an empty list, and the UI shows "No scores yet". _(API + manual)_
7. **Reload/resume:** A run auto-saves every 15 s and whenever it is paused. After a reload, a logged-in player sees "Continue run", which restores level, XP, HP, upgrades, time and kills. Finishing a run deletes the save. Each player has only one save, and a newer save overwrites the old one. _(API + manual)_
8. **Accounts & permissions:** Usernames are 3-16 characters `[A-Za-z0-9_]` and passwords at least 8 characters, otherwise **400**. A duplicate username returns **409**. A wrong password returns **401** with a generic message. A guest sees "Log in to save your score", and no score is sent or stored. `DELETE /api/scores/:id` returns **204** for an admin and **403** for a player. _(API + manual)_

## Uncertainties and resolutions

- **Cheating:** The game runs in the client, so a score cannot be fully trusted. -> The server checks plausibility (AC5). Full anti-cheat is out of scope, which is a documented limitation.
- **What "reload" restores:** Exact enemy positions are not saved. -> On resume, enemies are cleared and the player gets 3 s of invulnerability.
- **Frame-rate dependence:** -> A fixed timestep (60 updates/s) is used, and all timers run in game time. The game pauses when the tab is hidden.
- **Randomness vs. testing:** -> Spawns and upgrade offers come from a seeded RNG that tests inject.
- **Leaderboard scope:** All-time only. Time-based boards (e.g. weekly) are a likely change request, so scores store a timestamp.
- **Difficulty:** Spawn rate rises by 10% every 30 s, up to a maximum of 5 enemies/s. This cap matches the server's kill-plausibility rule.
