# AI usage

## Tools and working method

| Phase                          | Tool and model                           | How it was used                                                                                                                                                                                                         | How it was verified                                                                              |
| ------------------------------ | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Requirements analysis          | Claude (Cowork desktop app, Claude Opus) | Turned the homework PDF and my game idea into `SPECIFICATION.md`: roles, scenarios, AC1–AC8 and uncertainties                                                                                                           | Character count (`wc -m`), my own review against the PDF's assessment criteria                   |
| Implementation                 | Claude (Cowork)                          | Agentic loop: it wrote the code, ran the tests and the build, read the failures and fixed them                                                                                                                          | `npm test`, `npm run typecheck`, `npm run build`, headless-browser play-through with screenshots |
| Testing                        | Claude (Cowork)                          | Wrote 116 tests tagged by AC. Checked that the tests catch real defects by injecting faults on purpose (mutation check).                                                                                                | Each injected fault made the expected test fail, and the original code passed                    |
| Second implementation          | ChatGPT (GPT-5.6 Luna)                   | Generated a complete alternative solution from the same `SPECIFICATION.md` (Make this web based game using the SPECIFICATION.md, using the specification create tests for the game and then implement it, after zip it) | Same API probes and a browser play-through as for the main solution (see below)                  |
| Evaluation and version control | Claude (Cowork)                          | Compared the two solutions and built the commit history                                                                                                                                                                 | Probe script and raw results committed in `tools/compare/`                                       |

**Repository support for AI tools:**

- **`AGENTS.md`** holds the project rules every agent must follow: where code goes, no `Math.random()` in `shared/`, every rule change needs an AC-tagged test, and "done" means `npm test` and the type check pass.
- **`CLAUDE.md` and `.github/copilot-instructions.md`** both point to `AGENTS.md`, so Claude Code and Copilot pick up the same rules.
- **`.claude/commands/check-ac.md`** is a custom command, used as `/check-ac 5`. It finds one acceptance criterion's tests, runs them and lists clauses that aren't covered.

AC5 is mostly covered: all 35 tests in its two test files pass, and every clause has at least one test for the normal case and for invalid input. The gaps are all on the 401 path and in a few "stores nothing" checks.

## Decision cases

### Case 1 – The specification was too long (requirements phase)

- **Problem:** the specification must be at most 4,000 characters but still contain 6–8 verifiable acceptance criteria, the roles, the scenarios and the uncertainties.
- **Tool and context:** Claude, given the homework PDF and my idea: a Vampire Survivors-style React web app with a backend, reloadable runs and a leaderboard.
- **AI suggestion:** a specification with 8 criteria. Each one ties a specific input to an observable result, e.g. _"7 XP at level 1 → level 2 with 2 XP"_ and _"duration > 1800 s → 400"_. The first draft was 4,026 characters.
- **Decision: modified.** One uncertainty line ("Guest data: never persisted") was removed because AC8 already covers it, and the leaderboard-scope line was shortened.
- **Verification:**
  - `wc -m` gave 3,977 characters after the cuts.
  - Every criterion has a verification method written next to it, e.g. _(unit)_ or _(API + manual)_.
  - The difficulty uncertainty ties the spawn cap (5 enemies/s) to AC5's "kills > 5 × duration" rule, so honest runs can never be rejected. `engine.test.ts` checks the cap ("never spawns more than 5 enemies per second").

### Case 2 – A failing test: fix the test, not the code (testing phase)

- **Problem:** the AC6 tie-break test (two equal scores, so the earlier submission must rank first) failed on its first run. Only one of the two players appeared on the leaderboard.
- **Tool and context:** Claude, while running `npm test -w server` in its implement → test → fix loop.
- **AI analysis:** the second submission used 20 kills in 0 seconds. AC5 _correctly_ rejects that ("kills > 5 × duration" → 400), so the score was never stored. The production code was right, and the test data was wrong.
- **Decision: the production code was kept and the test was changed.** The test now uses 15 kills in 50 s (also 200 points) and asserts `expect(second.status).toBe(201)`, so a rejected submission can no longer hide behind the ordering check. Relaxing the validation to make the test pass was rejected, because it would have broken AC5.
- **Verification:**
  - The test passes on the correct code.
  - In a mutation check, I changed the `ORDER BY` in `server/src/repositories.ts` so newer entries win ties, and exactly this test failed.
  - Evidence: `server/test/scores.test.ts` → `edge: equal scores → the earlier submission ranks higher`.
- **Lesson:** a failing test is not automatically a bug in the code. AI-written tests need the same review as AI-written code.

### Case 3 – Saving the run when the tab closes (implementation phase)

- **Problem:** AC7 says that after a reload the player can continue the run. The autosave runs every 15 s, so up to 15 s of progress could be lost on reload.
- **Tool and context:** Claude, implementing `GameScreen.tsx` and the `PUT /api/runs/current` endpoint, which requires a `Bearer` token.
- **AI suggestion:** the first idea was `navigator.sendBeacon` on page close, with the server accepting `text/plain` bodies for it.
- **Decision: rejected and replaced.** `sendBeacon` cannot send an `Authorization` header, so the authenticated endpoint would answer 401. The solution uses `fetch(..., { keepalive: true })` in a `pagehide` handler instead, which keeps the header. The server's `text/plain` exception was removed again, so it only parses JSON.
- **Verification:**
  - Manual check M5 in `docs/TESTING.md`: play for 20 s or more, press F5, and "Continue run" restores the level, HP, time and kills.
  - The headless-browser smoke test did the same and passed.
  - Evidence: `client/src/api.ts` (`keepalive`), `GameScreen.tsx` (`pagehide`), `server/src/app.ts` (`express.json` only).
- **Limitation:** the close-tab save itself has no automated test. jsdom does not simulate `pagehide` plus `keepalive` realistically, so it is covered only by the manual check.

### Case 4 – Checking the AI's own verification (evaluation phase)

- **Problem:** the comparison script reported that the ChatGPT server answers malformed JSON with 401, which seemed odd.
- **Decision:** the result was not accepted at face value and was re-tested by hand with `curl`. The probe had sent the body **without** a `Content-Type: application/json` header, so it never tested malformed JSON. The probe was fixed and both servers were re-run on fresh databases. The real result: ChatGPT's server returns 400 as an HTML page that includes the parser's stack trace. The per-AC check counts in the report were corrected at the same time (AC8 11, AC6 3).
- **Lesson:** verification code written by AI can be wrong too, so surprising results have to be confirmed independently.

## Same specification implemented with two AI tools

The whole application was built twice from the same `SPECIFICATION.md`:

- **Claude version:** this repository.
- **ChatGPT version:** `alternatives/chatgpt-solution/`.

The full measured comparison is in [AI_COMPARISON.md](AI_COMPARISON.md).

**Summary**

- **Explicit rules:** both versions get the rules the spec states as exact numbers right. This covers AC5 score validation, AC6 leaderboard order and personal best, and AC8 account rules: 24 of 24 of these API probes pass in both versions.
- **Implicit requirements:** the ChatGPT version misses several requirements the spec only implies.
  - It accepts manipulated saved runs (e.g. 10⁹ HP).
  - Its in-game timer freezes while the player stands still.
  - It loses a second level-up gained from a single pickup.
  - It always shows "Score submitted", even when the server rejects the score.
  - Its `npm start` script is broken.
  - Only created 6 tests
  - Not really has scope for further development
- **Where the ChatGPT version is better:** it looks more polished and is about a quarter the size. It has only 6 tests, though, and the game logic sits inside one React component, so it can't be unit-tested.
- **Reasons for the difference:** the Claude version was built in an agentic loop that ran tests and fixed failures. It was created by one prompt but tried several times, because sometimes the chat just disappeard with GEMINAI aswell, or said that the zip creation is not usable now.

**Limitations of the comparison:**

- The probe script was written by Claude, one of the two tools being compared. To limit this, the expected results come only from the AC text, and the raw outputs are committed.
- Each version was played through once.
- The Claude version's tests were written by the same tool as its code.
- For Claude i already had pre-rules set for web based application create, thats why it used those ports and created a well defined structure for further use.
