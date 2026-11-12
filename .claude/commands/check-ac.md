---
description: Verify one acceptance criterion – find its tests, run them, report coverage gaps
argument-hint: <AC number, e.g. 5>
---

Verify acceptance criterion AC$ARGUMENTS of Night Swarm.

1. Read AC$ARGUMENTS in `SPECIFICATION.md` and quote it.
2. Find its row in `docs/TESTING.md` and every test whose name contains `AC$ARGUMENTS` (search `shared/test`, `server/test`, `client/src/test`).
3. Run only those test files with `npx vitest run <files>` inside the right workspace and report the result.
4. Compare the criterion with the tests. List each clause of the criterion and say whether a test covers it: normal case, edge cases, and invalid or unauthorised input.
5. If a clause is not covered, propose (but do not write) the missing test. Name the file and the test.

Do not change production code in this command.
