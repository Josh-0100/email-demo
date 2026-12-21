# Command-line checker

## Sub-features

- `node checker.js [file.csv]`, defaulting to `prospects.csv`
- Prints a table and writes `results.csv` (verdict, reason, matched company, number, type, generic inbox)
- Exits 1 with a message if `COMPANIES_HOUSE_API_KEY` is unset or the CSV is invalid

## How to get to it (user POV)

`export COMPANIES_HOUSE_API_KEY=...` then `node checker.js prospects.csv` from the repo root.

## Driving it with node

Run it from the evidence folder with the stub so `results.csv` lands there: `COMPANIES_HOUSE_API_KEY=stub-key NODE_OPTIONS="--require <stub>" node <repo>/checker.js cli-input.csv`. Check `results.csv` holds all three verdicts.

## Gotchas

- `results.csv` is written to the current folder, not next to the input file.
- `require('./checker')` runs the CLI, because it has no exports.
