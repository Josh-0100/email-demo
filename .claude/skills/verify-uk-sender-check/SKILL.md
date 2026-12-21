---
name: verify-uk-sender-check
description: Drive the UK sender check (PECR prospect checker) the way a user does and save proof. Covers the Next.js web page, its /api/check route and the checker.js CLI. Use after any change to lib/pecr.js, checker.js or web/, before saying the change works.
---

# Verify UK sender check

One script does everything: `scripts/journey.sh`. Run it from the repo root.

```
.claude/skills/verify-uk-sender-check/scripts/journey.sh          # everything
.claude/skills/verify-uk-sender-check/scripts/journey.sh doctor   # is the instance worth driving?
.claude/skills/verify-uk-sender-check/scripts/journey.sh api      # gate, limits, verdicts over HTTP
.claude/skills/verify-uk-sender-check/scripts/journey.sh web      # the page in a real browser
.claude/skills/verify-uk-sender-check/scripts/journey.sh cli      # node checker.js
```

Each step prints `PASS:` or `FAIL:` and the script exits non-zero on the first failure.

## Launch

`journey.sh` runs `next build` in `web/`, then starts `next start` on port 3210 (`VERIFY_PORT` to change) with:

- `ACCESS_CODE=verify-local-code`
- `COMPANIES_HOUSE_API_KEY=stub-key`
- `NODE_OPTIONS=--require scripts/companies-house-stub.cjs`

Ready means the home page answers on that port. The script refuses to start if the port is already taken, so it never drives someone else's server.

The stub replaces `fetch` only for `api.company-information.service.gov.uk`, the one external system. Everything else is the real build: the route, the access-code gate, `lib/pecr.js`, the page and the CLI. The stub knows three companies:

| Search | Register says | Verdict with the smoke CSV |
|---|---|---|
| matillion | MATILLION LIMITED, active, M3 5GS | OK_CORPORATE |
| peak ai | PEAK AI LIMITED, active, London EC2N 4BQ | REVIEW (postcode differs) |
| european bakery | EUROPEAN BAKERY LTD, dissolved | NEEDS_CONSENT |

Any other name returns no results. Every call is logged with a timestamp to `companies-house-calls.log`, which is how the 600 ms gap is checked.

To check against the real register instead, start the app yourself with the real key (`cd web && npm run dev`) and use the share link. Never put the key in a file.

## Doctor

`journey.sh doctor` checks three things: the port is owned by the server this run started, the page contains the headline "cold email", and the API answers 401 with no access code. A 200 there means an old build without the gate.

## Drive

- **API:** `curl -X POST -H "x-access-code: <code>" --data-binary "<csv>" http://localhost:3210/api/check`. Expects 401 without or with a wrong code, 400 for 26 rows or a CSV with no `company` column, and 200 with one result per row.
- **Web:** the gstack browser (`~/.claude/skills/gstack/browse/dist/browse`, or `BROWSE`). Stable selectors: `textarea` (prospects), `#code` (access code), `button` (Check), `.summary` (summary line), `tbody .badge` (verdict badges), `.error` (error box). Open `/?code=<code>` so the page fills the code in itself.
- **CLI:** `node checker.js <file.csv>` with the stub. It writes `results.csv` in the current folder, so the script runs it inside the evidence folder.

## Evidence

Saved to `$FACTORY_EVIDENCE_DIR` when the factory runs it, otherwise `.factory/verify-evidence/<timestamp>/` (gitignored):

- `result.txt`: every PASS and FAIL line
- `api-results.json`: the 200 response for the smoke CSV
- `web-1-before-check.png`, `web-2-results.png`, `web-3-phone.png`, `web-4-no-code.png`
- `companies-house-calls.log`: each lookup with its timestamp
- `results.csv`, `cli-output.txt`: the CLI run
- `build.log`, `server.log`

## Cleanup

The script kills only the server PID it started, on exit, including after a failure. Evidence stays.

## Features

See `features/README.md`.
