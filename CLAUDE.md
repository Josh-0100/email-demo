# UK sender check

Checks UK prospects against Companies House and labels each OK_CORPORATE, REVIEW or NEEDS_CONSENT (PECR screening). The CLI and the Next.js web app share one library.

## Commands

| What | Command (from the repo root) |
|---|---|
| Lint | `npm run lint` |
| Type check | `npm run typecheck` |
| Tests | `npm test` |
| Architecture rules | `factory check rules` |
| Dev server | `cd web && COMPANIES_HOUSE_API_KEY=... ACCESS_CODE=... npm run dev`, then open `http://localhost:3000/?code=<ACCESS_CODE>` |
| CLI | `COMPANIES_HOUSE_API_KEY=... node checker.js prospects.csv` |
| Verify (drives the real app) | `.claude/skills/verify-uk-sender-check/scripts/journey.sh` |
| Everything | `factory run` |

## Layout

- `lib/`: the shared logic (`classify`, CSV parsing, Companies House search, the rate-limit queue). No packages, no environment reads.
- `checker.js`: the CLI. Reads the key from the environment and writes `results.csv`.
- `test.js`: unit tests for `lib/`, run with Node's built-in test runner.
- `web/`: the Next.js app deployed to Vercel (Root Directory `web`). `web/app/api/check/route.ts` is the only server code.
- `.claude/skills/verify-uk-sender-check/`: the verify skill, its Companies House stub and the feature map.
- `.github/workflows/`: CI running lint, types and tests on every push and pull request.

## Rules

| Rule | What enforces it |
|---|---|
| Done means evidence: the command run and its output. | Factory hook: `factory run` after each change, evidence saved per station |
| Lint, types and tests pass. | `npm run lint`, `npm run typecheck`, `npm test`, in CI (`.github/workflows/checks.yml`) and the factory static stage |
| The verify skill drives the changed feature and saves proof. | Factory runtime station: `journey.sh all`, tagged with every feature in the map |
| No narration comments: `/pstack:no-comments` before each PR. | `factory check comments --max 32 lib checker.js web/app web/next.config.ts` (budget frozen at today's count) |
| A mistake corrected twice gets encoded: `/pstack:correct`. | Not enforced yet |
| No new dependencies beyond Next.js. | `factory check rules`: `no-packages-outside-web` |
| The Companies House key and access code stay on the server. | `factory check rules`: `env-read-on-the-server`, `no-public-env`, `page-calls-the-api` |
| `lib/` stays shared by both front ends. | `factory check rules`: `lib-stands-alone` |
| Never put the API key in any file. | `factory check rules`: `no-key-in-code`, for code files only. README, CSV and JSON files are not checked yet |
