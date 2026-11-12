# Same specification, two AI tools – comparison

The same specification (`SPECIFICATION.md`, AC1–AC8) was implemented twice:

| | **Version A** – this repository | **Version B** – `night-swarm_by_gpt.zip` |
|---|---|---|
| Tool | Claude (Cowork), agentic: wrote code, ran tests and fixed failures in a loop | ChatGPT, _fill in: model, prompt and whether you iterated_ |
| Structure | npm workspaces: `shared/` rules, `server/`, `client/` – 37 source files | 4 source files: `App.tsx`, `rules.ts`, `server/index.ts`, `main.tsx` |
| Size (TS/TSX, excluding tests) | ≈ 89 KB, ≈ 2,450 non-blank lines, longest line 124 chars | ≈ 24 KB, ≈ 160 non-blank lines, longest line 931 chars (minified style) |
| Automated tests | 116 (62 rules, 41 API, 13 UI) | 6 (rules only) |
| `any` types | 0 | 9 |
| Stack | React 18, Vite 5, Express 5, better-sqlite3, JWT | React 18, Vite 6, Express 4, better-sqlite3, JWT, lucide-react icons |

## Method

All checks were run on 2026-11-06 on fresh installs of both versions.

1. **Build checks:** `npm install`, the test suite, `tsc` and `npm run build` for each version.
2. **The same black-box API probes against both servers.** `tools/compare/probe.mjs` sends identical requests through a thin adapter, because the URLs differ (e.g. `/api/auth/register` vs `/api/register`). The expected result of each probe comes straight from the acceptance criteria, not from either implementation. Raw results are in `docs/comparison/`.
3. **Browser play-through (Playwright)** of the GPT client: guest run, logged-in run, pause, reload and continue, game over and leaderboard. Version A was play-tested the same way during development.
4. **Code review** of every acceptance criterion where behaviour can't be triggered reliably from outside (e.g. two level-ups at once).

## Results

### 1. Build and tooling

| Check | A | B |
|---|---|---|
| `npm install`, `npm test`, type check, `npm run build` | ✅ all pass | ✅ all pass |
| `npm start` (production) | ✅ one server serves both the API and the built client | ❌ runs `node dist-server/index.js`, but nothing produces `dist-server/` |
| Admin account | env vars `ADMIN_USERNAME` / `ADMIN_PASSWORD` | manual SQL `UPDATE users SET role='admin'` |

### 2. API probes

Result: **A 33/33, B 29/34.** B gets one extra probe because it stores raw weapon stats. Four further probes are informational only.

| Area | A | B |
|---|---|---|
| AC5 – valid score; invalid scores (formula, negative, fractional, > 1800 s, > 5 kills/s, strings); no or bad token; nothing stored | 10/10 | 10/10 |
| AC6 – top 10 sorted, tie → earlier submission, personal best not lowered | 3/3 | 3/3 |
| AC8 – 4 invalid registrations, 3/16-character boundaries, duplicate → 409, wrong password → 401, same message for an unknown user, player delete → 403, admin delete → 204 | 11/11 | 11/11 |
| AC7 – guest cannot save; a newer save overwrites the older one | 2/2 | 2/2 |
| AC7 – **tampered save** (HP 10⁹, upgrade level 99, XP above the threshold; B also: weapon damage 10⁹) | ✅ 3/3 rejected with 400 | ❌ **0/4: all accepted (204)** |
| Robustness – empty body, wrong field types, server still up afterwards | 3/3 | 3/3 |
| Robustness – malformed JSON | ✅ 400 with a JSON error | ❌ 400, but as an **HTML page with the parser's stack trace** |

Spec-silent behaviour, recorded for information only:

| Case | A | B |
|---|---|---|
| Register `ALICE` when `alice` exists | 409 (case-insensitive) | 200 (both exist) |
| Personal best with no scores | `null` | `0` |
| Admin deletes id 999999 or `abc` | 404 / 400 | 204 / 204 |
| Register response status | 201 | 200 |

**Reading:** both tools got the rules that the spec states as explicit numbers exactly right (AC5, AC6, AC8). The difference lies in what the spec implies but doesn't spell out. B validates only `level`, `xp` and `elapsed` of a saved run and stores the rest, including raw combat stats, as given. **Continue run** then loads it as-is, so a hand-edited save gives a 10⁹-damage weapon. AC5 still bounds the final score, but the run is no longer a real run.

### 3. Gameplay (browser)

| Behaviour | A | B |
|---|---|---|
| AC1 – auto-fire at the nearest enemy, gems give XP | ✅ | ✅ (only fires at enemies within a 500 px range) |
| HUD timer while standing still | ✅ updates 10×/s | ❌ **stays at `00:00`.** Sampled 6× over 6 s: `00:00` every time. After pausing and continuing, it showed `00:06`. |
| AC2 – two level-ups from one pickup | ✅ the second choice opens right after the first (unit test) | ❌ only one choice is shown and the second level-up is lost (code review: `App.tsx` l.51 calls `levelUp()` once whatever `result.levels` is, and `selectUpgrade` returns straight to `playing`) |
| AC4 – score shown and submitted | ✅ shows the formula, rank and personal best | ✅ submitted (verified in the DB: 148 = 12 × 10 + 28) |
| AC4 – feedback when submission fails | ✅ "Score not saved: …" | ❌ always says "Score submitted", because errors are swallowed by `catch {}` |
| 30-minute limit (AC5 rejects > 1800 s) | ✅ the run ends as a victory at 30:00 | ❌ the run continues, and the score is then rejected silently |
| AC7 – pause saves; reload offers "Continue run" | ✅ | ✅ |
| AC7 – save when closing the tab | ✅ `pagehide` + `keepalive` | ⚠️ only the 15 s autosave or pause |
| AC8 – guest sends no score | ✅ | ✅ (no API calls during a guest run) |
| World | infinite, camera follows the player, 2 enemy types | player clamped to the window, 1 enemy type |
| Visual design | functional, plain | ✅ more polished: landing page, icons, leaderboard on the home screen |

**Why B's timer freezes:** the game loop changes `run.elapsed` directly on the React state object (`s.elapsed += step`). React only re-renders when another `setRun` happens, such as a kill or damage. The same design also triggers `setRun` 60 times per second while an enemy touches the player. A keeps the simulation in a plain object (`shared/src/engine.ts`) and re-renders the overlays on a 100 ms timer.

### 4. Testability and maintainability

- **A:** the whole simulation is a pure function, `step(state, input, dt)`, with a seeded RNG. AC1 and AC2 behaviour is therefore unit-tested, e.g. "fires every 1.0 s at the nearer enemy" and "two thresholds → two choices". Each test name carries its AC number.
- **B:** only XP, upgrade and score helpers are pure (`rules.ts`). Movement, firing, spawning, damage and level-up flow live inside a `useEffect` in `App.tsx`, so AC1, AC2 (UI flow), AC4 (game over) and AC7 (resume) cannot be unit-tested without restructuring. `supertest` is installed but unused, so there are no API tests.
- **Defence risk:** B's minified style (one 931-character line holds the whole registration handler) is hard to explain line by line. A is about 3.7× larger, so there is more code to learn, but each file has one job.

## Verdict

- **B (ChatGPT)** produced a compact, good-looking app in one pass. It is correct on every rule the spec states as a hard number. Its weaknesses cluster where the spec is implicit: tamper-proof saves, multiple level-ups, the 30-minute end and honest error feedback. It is also hard to test because the game logic is mixed into one React component.
- **A (Claude)** is larger and visually plainer. It met all spec-based probes, rejected tampered saves, and has tests for each AC. Most of its extra size is validation, structure and tests.
- **Takeaway for the working method:** the tool that ran its own tests and fixed failures in a loop caught more implicit requirements. The one-shot output needed a careful human review to find them. In both cases the AI's output had to be verified against the AC list rather than trusted.

## Limitations of this comparison

- The probe script and this analysis were written by Claude, i.e. by one of the two tools being compared. To limit bias, every expected result is taken from the AC text, and the raw outputs are committed so they can be re-checked. **Review them yourself before the defence.**
- B's prompt and the number of iterations are not recorded here (_fill in_). A was built over several iterations with test feedback, so the comparison is "agentic workflow vs. single generation" as much as "Claude vs. ChatGPT".
- One play-through per version; difficulty and balance were not measured systematically.
- A's 116 tests were written by the same tool that wrote its code, so they may share its blind spots. The common probes are the only check that is independent of either version's own tests.
