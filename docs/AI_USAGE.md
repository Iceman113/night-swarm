# AI usage

> **To do (student):** this file must describe **your** decisions in your own words. The assessor will ask about them during the defence. The structure below follows the homework requirements. Replace every _italic placeholder_.

## Tools and working method

| Phase | Tool and model | How it was used |
|---|---|---|
| Requirements analysis | Claude (Cowork) | Drafted `SPECIFICATION.md` from the homework PDF: AC1–AC8 and the uncertainties. Checked against the 4,000-character limit. |
| Implementation | Claude (Cowork) | Generated the first working version: the shared rules, the API and the React client. |
| Testing | Claude (Cowork) + _your verification_ | Generated Vitest/Supertest/Testing Library tests tagged by AC. Results verified by running `npm test`. |
| _Second tool for the double implementation_ | _e.g. Gemini / Antigravity, GitHub Copilot_ | _see below_ |

AI support in the repository: `AGENTS.md` (project rules for every agent), `CLAUDE.md` and `.github/copilot-instructions.md` (both point to `AGENTS.md`), and `.claude/commands/check-ac.md` (a custom command that verifies one acceptance criterion).

## Decision cases

For each case, record the problem, the tool, the context and key instruction given to the AI, the essence of its suggestion, your decision (accept, modify or reject) with technical reasons, and the evidence (a test, commit or test run).

### Case 1 – _title_

_…_

### Case 2 – _title_

_…_

### Case 3 – _title_

_…_

> Candidate from the first implementation session. Verify it yourself before using it. A tie-break test in `server/test/scores.test.ts` first **failed**: the test data submitted 20 kills in 0 s, and AC5 correctly rejects that. The fix went into the **test data**, not the production code, because the validation rule matched the spec. Evidence: the test `edge: equal scores → the earlier submission ranks higher` now also asserts `expect(second.status).toBe(201)`, so a rejected submission can no longer hide behind the ordering check.

## Same feature implemented with two AI tools

Full measured comparison (Claude vs ChatGPT, whole app against the same spec): [AI_COMPARISON.md](AI_COMPARISON.md). Summarise it below in your own words.

- **Feature:** _e.g. AC6 leaderboard tie-break and personal best, or the AC7 snapshot validation_
- **Tool A:** _…_ **Tool B:** _…_
- **Prompt and context given to both:** _…_
- **Differences:** correctness against the AC tests, code structure, edge cases handled, amount of manual fixing needed.
- **Verdict and limitations of the comparison:** _…_
