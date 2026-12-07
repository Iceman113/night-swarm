# Test plan

Run everything with `npm test` from the repository root. Each test name starts with the acceptance criterion it checks (e.g. `AC5 – …`).

| Package | Tool | Environment |
|---|---|---|
| `shared` | Vitest | Node, pure functions, seeded RNG |
| `server` | Vitest + Supertest | Express app with in-memory SQLite and a fake clock |
| `client` | Vitest + Testing Library | jsdom, `fetch` mocked |

## Acceptance criteria → verification

| AC | What is checked | Automated tests | Manual check |
|---|---|---|---|
| **AC1** Core loop | Movement speed and diagonal normalisation. Auto-fire every 1.0 s at the **nearest** enemy. No target means no shot. A kill drops a gem, and pickup gives +1 XP. | `shared/test/engine.test.ts` → `AC1 – core loop` | M1 |
| **AC2** Level-up | Threshold 5 × level, carry-over (7 XP → Lv 2 with 2 XP), multiple level-ups appear one after another, time frozen while choosing, invalid choice rejected | `shared/test/leveling.test.ts`, `shared/test/engine.test.ts` → `AC2 – …`, `client/src/test/components.test.tsx` → `AC2/AC3 – level-up modal` | M2 |
| **AC3** Upgrade limits | A max-level upgrade is never offered, fewer than 3 eligible shows only those, none eligible shows Heal 30% | `shared/test/upgrades.test.ts`, `shared/test/engine.test.ts` → `AC3 – Heal card` | – |
| **AC4** Score | Formula `kills × 10 + ⌊seconds⌋`, death at HP 0, 30-minute victory, auto-submit when logged in | `shared/test/score.test.ts`, `engine.test.ts` → `AC4 – …`, `server/test/scores.test.ts`, `components.test.tsx` → `AC4/AC8 – game over screen` | M3 |
| **AC5** Invalid score | Formula mismatch, negative, non-integer, > 1800 s, > 5 kills/s → 400 and nothing stored. No token or a bad token → 401. | `shared/test/score.test.ts` → `AC5 – …`, `server/test/scores.test.ts` → `AC4/AC5 – submitting scores` | – |
| **AC6** Leaderboard | Top 10, highest first, ties → earlier submission, personal best only rises, empty list → "No scores yet" | `server/test/scores.test.ts` → `AC6 – …`, `components.test.tsx` → `AC6 – leaderboard view` | M4 |
| **AC7** Reload/resume | Snapshot keeps level, XP, HP, upgrades, time and kills. Enemies are cleared and the player gets 3 s of invulnerability. One save per player, overwritten by newer saves. A finished run deletes the save. A tampered snapshot gets 400. | `shared/test/snapshot.test.ts`, `server/test/runs.test.ts`, `server/test/scores.test.ts` → `AC7: submitting…` | M5 |
| **AC8** Accounts and permissions | Username and password rules (400, with boundaries 3/16/8), duplicate (case-insensitive) → 409, generic 401, guest sends nothing, admin delete 204, player delete 403 | `server/test/auth.test.ts`, `server/test/scores.test.ts` → `AC8 – admin deletes scores`, `components.test.tsx` → `AC8 – …` | M6 |
| Regression | Data in the SQLite file survives a restart and re-running migrations | `server/test/persistence.test.ts` | – |

### Cases required by the assessment guide

| Required case | Example test |
|---|---|
| Normal case | `AC4/AC5 – submitting scores › normal: a valid score is stored and appears on the leaderboard` |
| Edge case 1 | `AC2 – XP thresholds and carry-over › edge: crossing several thresholds at once gives several level-ups` |
| Edge case 2 | `AC6 – leaderboard and personal best › edge: equal scores → the earlier submission ranks higher` |
| Invalid input | `AC4/AC5 – submitting scores › invalid: more than 5 kills per second → 400 and nothing is stored` |
| Unauthorised operation | `AC8 – admin deletes scores › unauthorised: a player → 403 and the entry stays` |
| Regression | `persistence › scores survive reopening the database file` (to be extended for the change request) |

## Manual checks

Start the app with `npm run dev` and open http://localhost:5173.

| # | Steps | Expected result |
|---|---|---|
| M1 | Start a new run and do not touch the keyboard for 5 s. Then hold D. | Yellow projectiles fly towards the closest enemy about once per second. Holding D moves the player right, and the grid scrolls. |
| M2 | Play until the XP bar fills. | The game freezes and a "Level N!" dialog shows 3 different cards. Clicking one, or pressing 1–3, resumes the game. |
| M3 | Log in, play and let enemies kill you. | The game-over panel shows `K kills × 10 + S s = score`, then "New personal best!" or "Personal best: …". |
| M4 | Delete `server/data/night-swarm.db`, restart, then open Leaderboard. | "No scores yet". |
| M5 | Log in and play for at least 20 s (the HUD shows "Run saved"). Press F5. | The menu shows "Continue run · Lv X · m:ss". Clicking it shows "Run restored" with the same level, HP, time and kills, and no enemies. |
| M6 | Log out, play a run and die. | The game-over panel shows "Log in to save your score". The browser DevTools Network tab shows **no** `POST /api/scores` request. |

## Known-faulty vs. corrected version

The assessment requires at least one test that **fails on a faulty version and passes on the corrected one**, with both test runs kept.

### Real defect: score ids such as "1e2" or " 7" were accepted

This defect was in the AI-generated first version and was found by the edge-case tests. It was not injected on purpose.

- **Faulty code:** `server/src/routes/scores.ts` in `DELETE /api/scores/:id` read the id with `Number(req.params.id)`. `Number()` also accepts `"1e2"` (→ 100), `"0x10"` (→ 16) and `" 7"` (→ 7). An admin request for `/api/scores/%207` would therefore have deleted score 7.
- **Expected behaviour (AC8):** only a plain positive decimal id is valid. Anything else must return 400 and delete nothing.
- **Failing run:** `cd server && npx vitest run test/edge-cases.test.ts` → 3 failed, 35 passed (`expected 404 to be 400`). Saved in [`test-runs/score-id-faulty.txt`](test-runs/score-id-faulty.txt).
- **Fix:** the id must match `/^[1-9][0-9]*$/` before it is converted.
- **Passing run:** 38 passed, saved in [`test-runs/score-id-fixed.txt`](test-runs/score-id-fixed.txt).

### Other candidates (deliberately injected faults)

If you also want to demonstrate a deliberately injected fault, label it clearly as one. Record:

1. **The faulty code:** the commit hash or file and lines.
2. **The failing test run:** the command and pasted output, saved for example in `docs/test-runs/faulty.txt`.
3. **The fix:** the commit hash or diff.
4. **The passing test run:** `docs/test-runs/fixed.txt`.
5. **Explanation:** what the defect was and what the expected behaviour is.

Good candidates in this codebase:

- `shared/src/score.ts` → `validateScoreSubmission`: change `kills > MAX_SPAWN_RATE * durationSeconds` to `>=`. The edge test "exactly 5 kills per second is accepted" fails.
- `shared/src/leveling.ts` → `addXp`: replace the `while` with an `if`. The test "crossing several thresholds at once" fails.
- `server/src/repositories.ts` → `getLeaderboard`: change the `ORDER BY` to `s.score DESC, s.id DESC`, so the newest entry wins ties. The tie-break test fails.

(All three were checked: each makes exactly the named test(s) fail, and the original code passes.)

## Edge cases (`*/edge-cases.test.ts*`)

112 extra tests in `shared/test/edge-cases.test.ts`, `server/test/edge-cases.test.ts` and `client/src/test/edge-cases.test.tsx`. Each `describe` block names the AC it extends.

| AC | Edge cases covered |
|---|---|
| AC1 | Oversized input is normalised (no speed hack). Multishot with a single enemy. Pierce kills two enemies in a line, without pierce only one. A projectile never hits the same enemy twice. Gems just inside or just outside the pickup radius. A far-away enemy is moved back to the spawn ring, not counted as a kill. |
| AC2 | +0 XP. 30 XP → three level-ups in a row. XP gained while paused opens the choice only after resuming. Esc during a level-up neither pauses nor skips the choice. Death and level-up in the same tick → game over. |
| AC3 | Exactly 3 or exactly 1 eligible upgrade. An upgrade at level 4 is still offered. Heal and Vitality at full HP. A forged offer of a max-level card is refused. |
| AC4/AC5 | Score 0 in the first second. Smallest valid submission. NaN, Infinity, fractional level, booleans, huge numbers. **Five simulated 90-second runs always produce a score the server accepts.** A `userId` in the body is ignored. A JSON `null` body → 400. A body over 32 kB → 413. |
| AC6 | Exactly 10 entries. An 11th score that ties 10th place but came later is left out. A three-way tie. The same player can hold several places. Deleting a personal best falls back to the next best, or to `null`. |
| AC7 | HP exactly at max with Vitality 5, fractional HP, XP one below the threshold, 1799.99 s, kills exactly at the limit: all accepted. One step over each limit is rejected. A real 60-second run's snapshot validates. Restoring the same save twice gives identical runs. Contact does no damage for 3 s after resuming. |
| AC8 | Accented usernames ("László"), leading or trailing spaces, SQL-looking text. Passwords of exactly 72 bytes are accepted and 73 bytes rejected; accented characters count as 2 bytes. Login: the username is case-insensitive, the password is case-sensitive and a trailing space matters. Expired token, deleted user's token, and a validly signed token that claims "admin" for a player (still 403). Lowercase `bearer`. Deleting the same score twice (204, then 404). Malformed ids. |
| UI | Time formatting at 0, 59.99, 1799.9 and 1800 s. Key 4 with 3 cards, key 2 with 1 card, letters. HUD at 14/15 XP and with 0.3 HP shown as 1. Victory and instant-death screens. A score outside the top 10. Server unreachable. Leaderboard API error. Admin Cancel sends no DELETE. Client form boundaries. The server's 409 message is shown in the form. |

Three problems found while writing these tests were fixed:

- **Passwords longer than 72 bytes:** bcrypt ignores everything after byte 72, so a *different* password with the same first 72 bytes logged in. Registration now rejects passwords over 72 bytes, and login refuses them before comparing (`MAX_PASSWORD_BYTES` in `shared/src/api-types.ts`).
- **`Authorization: bearer …` was rejected (401):** scheme names are case-insensitive under RFC 7235, so `server/src/auth.ts` now compares the scheme case-insensitively.
- **Malformed score ids:** see *Real defect* above.
