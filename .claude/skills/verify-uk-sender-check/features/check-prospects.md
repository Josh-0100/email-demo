# Check prospects in the browser

## Sub-features

- Textarea pre-filled with the 10-row demo CSV
- Check button, disabled and reading "Checking…" while it runs
- Three count tiles, the summary line ("N checked: X OK, Y review, Z need consent") and the results table
- Coloured badges: green OK_CORPORATE, amber REVIEW, red NEEDS_CONSENT
- Matched company name and number under each result
- On screens 640 px wide or less, each row becomes a stacked card

## How to get to it (user POV)

Open the share link `/?code=<code>`, edit the CSV if you like, click **Check**.

## Driving it with the gstack browser

`fill textarea "<csv>"`, `click button`, `wait .summary`, then read `.summary` and count `tbody .badge`. The smoke CSV must give "3 checked: 1 OK, 1 review, 1 need consent". Set `viewport 390x844` and check `document.documentElement.scrollWidth > window.innerWidth` is false for the phone layout.

## Gotchas

- The textarea is a React controlled input. Use `fill`, not a script that sets `.value`, or the page never sees the change.
- About 600 ms per row, so 25 rows take about 15 seconds.
- The pre-filled demo CSV has names the stub doesn't know, so they all come back NEEDS_CONSENT. Use the smoke CSV.
