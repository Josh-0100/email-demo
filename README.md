# UK sender check

Checks a list of prospects against Companies House before cold email, so sole traders and partnerships
(treated as individuals under UK PECR) are flagged instead of emailed.

| Verdict | Meaning |
|---|---|
| `OK_CORPORATE` | Active Ltd / LLP / PLC, and the name and email domain match |
| `REVIEW` | Something was found, but a person should check (several similar names, unusual company type, Gmail address, domain mismatch, postcode mismatch) |
| `NEEDS_CONSENT` | No matching active company, so treat as a possible sole trader or partnership |

The rule: when unsure, fall to the safer label. "Not found" never becomes "OK".

## Setup

1. **Node 18 or newer.** Check with `node --version`. No packages to install: it uses Node's built-in `fetch` and test runner.
2. **Companies House API key (free).** Register at developer.company-information.service.gov.uk, create an application, then add a **REST** API key.
3. **Give the key to the script** through an environment variable, so it never ends up in your code or on GitHub:
   - macOS/Linux: `export COMPANIES_HOUSE_API_KEY=your-key-here`
   - Windows PowerShell: `$env:COMPANIES_HOUSE_API_KEY="your-key-here"`

   This only lasts for that terminal window. Open a new window and you'll need to set it again.

## Run

```bash
node --test                      # runs the tests with fake data (no key needed)
node checker.js prospects.csv    # checks your real list, saves results.csv
```

`prospects.csv` needs the columns `company,email,postcode` (any capitalisation). Postcode is optional, but it helps pick the right company when several have similar names. Blank lines are skipped. Values can't contain commas: a row with too many commas is rejected with an error rather than guessed.

## Web app

A small Next.js page in `web/` that does the same check in the browser: paste a CSV, press **Check**, get a table of verdicts. It uses the same code as the command line (`lib/pecr.js`), so both always agree.

```bash
cd web
npm install
export COMPANIES_HOUSE_API_KEY=your-key-here
export ACCESS_CODE=pick-a-code
npm run dev                      # then open http://localhost:3000/?code=pick-a-code
```

- The key is read on the server only (`process.env`). It is never sent to the browser. Copy `.env.example` to `web/.env.local` if you'd rather not export it each time; `.env*` files are ignored by git.
- Up to 25 prospects per check. Every Companies House lookup the server makes waits its turn in one queue, at least 600 ms apart, so a check takes about a second per row.
- Checks need an access code, so only people you send the link to can spend your Companies House key. Set `ACCESS_CODE` (any long random string) next to the key, then share `https://your-site/?code=THE-CODE`. The page fills the code in from the link; the API refuses any request without it. Change `ACCESS_CODE` to cut off old links.
- On Vercel, set the project's Root Directory to `web` and add `COMPANIES_HOUSE_API_KEY` and `ACCESS_CODE` under Settings → Environment Variables.

## How it decides

1. Searches Companies House for the company name.
2. Drops dissolved and other non-active companies, then keeps those whose name closely matches. "Ltd", "&" and punctuation are ignored, and similarity has to be 80% or higher.
3. If several match, the postcode picks one. Otherwise the prospect goes to REVIEW.
4. If the register shows no status for the match (registered charities, for example), it goes to REVIEW.
5. Checks the company type is corporate (ltd, plc, llp and a few others). Anything else goes to REVIEW.
6. Checks the email domain belongs to that company. A Gmail address or a mismatched domain goes to REVIEW.
7. If a postcode was given, checks it against the registered address. A different postcode goes to REVIEW.

## Known limits

Real examples from the demo list (`prospects.csv`, checked live against Companies House):

**The registered address is not the trading address.** Companies House holds the *registered office*, which is often an accountant's or head office, not where the business trades.

- Row 3, **Peak AI** (Manchester, postcode M2 3HR): PEAK AI LIMITED (09307701) is registered at 22 Bishopsgate, London EC2N 4BQ. Name matches, postcode doesn't, so REVIEW.
- Row 5, **Ancoats Coffee Co** (Ancoats, M4 5BA): ANCOATS COFFEE LIMITED (08486023) is registered in Preston, PR1 6AS. Same result: REVIEW.

**The trading name is not the registered name.** The check matches names by shared words, and a real company can fall below the 80% bar.

- Row 6, **Pollen Bakery**: the company is POLLEN BAKERY GROUP LIMITED (16471409), an active Ltd. "Pollen Bakery" shares 2 of its 3 words (67%), so it isn't matched and comes out NEEDS_CONSENT with the reason "could be a sole trader". The label is the safe one, but the reason is wrong.
- Row 7, **Companio Bakery**: searching "Companio Bakery" doesn't return COMPANIO LTD (12261763) at all; searching "Companio" does, registered in Hinckley, LE10 1QU. Even if found it would share only 1 of 2 words (50%). Result: NEEDS_CONSENT for what is probably a limited company.

So:

- **Not found doesn't prove someone is a sole trader.** Rows 6 and 7 are limited companies the check couldn't match.
- Overseas companies won't be on the register.
- **UK GDPR still applies to named people at limited companies.** This only covers the PECR consent question.
- Name matching uses simple word overlap, so unusual names can be missed.
- The web app's 600 ms queue is per server. If Vercel runs several copies at once under heavy use, each keeps its own queue.
- A screening aid, not legal advice.
