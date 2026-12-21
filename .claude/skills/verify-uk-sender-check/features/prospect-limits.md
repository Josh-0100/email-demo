# CSV rules and the 25-row cap

## Sub-features

- More than 25 rows: 400 "Too many prospects: got N, the limit is 25 per check."
- No `company` column in the first line: 400
- A value with a comma in it: 400 naming the row
- Header in any capitals; blank and comma-only rows skipped
- A 600 ms gap between Companies House calls, shared by every check the server runs

## How to get to it (user POV)

Paste a long list or a CSV with the wrong header and click Check. The error shows above the results.

## Driving it with curl

POST 26 rows with the right code and expect 400 with "Too many prospects". POST `name,email` and expect 400. The gap is checked from the timestamps in `companies-house-calls.log`.

## Gotchas

- The cap and CSV checks run before any lookup, so they cost no Companies House calls.
- The 600 ms queue is per server instance. On Vercel two instances could each call at that rate.
