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

Fill in this section yourself, with your own defect or a clearly labelled deliberately injected fault. Record:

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
