# Reproducing the comparison

The comparison report is [`docs/AI_COMPARISON.md`](../../docs/AI_COMPARISON.md).

`probe.mjs` sends the same spec-based HTTP requests to either implementation through a small adapter. The adapter is needed because the two APIs use different URLs and field names.

```bash
# Version A (this repo): start with an admin account
cd server && PORT=3101 DATABASE_FILE=/tmp/a.db ADMIN_USERNAME=admin ADMIN_PASSWORD=admin12345 npx tsx src/index.ts
node tools/compare/probe.mjs claude http://localhost:3101 > a.json

# Version B (GPT zip, unpacked elsewhere, with `npm install` already run there)
PORT=3201 DB_PATH=/tmp/b.db npx tsx server/index.ts
node tools/compare/probe.mjs gpt http://localhost:3201 /tmp/b.db /path/to/gpt/node_modules > b.json
```

- **Fresh databases:** start both servers on empty databases, because the probe counts leaderboard entries.
- **Node version:** the script needs Node 22 or newer for `fetch` and `AbortSignal.timeout`.
- **Admin account for B:** B has no admin setup, so the script promotes `admin` by editing B's SQLite file directly.
- **Saved outputs:** the results from 2026-11-06 are `probe-results-claude.json` and `probe-results-gpt.json`.
