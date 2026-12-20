const fs = require('fs');
const { parseCsv, checkProspects, searchCompanies } = require('./lib/pecr');

function writeCsv(path, rows) {
  const cols = ['company', 'email', 'postcode', 'verdict', 'reason', 'matched_company', 'company_number', 'company_type', 'generic_inbox'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  fs.writeFileSync(path, [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n'));
}

async function main() {
  const apiKey = process.env.COMPANIES_HOUSE_API_KEY;
  if (!apiKey) {
    console.error('Set COMPANIES_HOUSE_API_KEY first (see README).');
    process.exit(1);
  }
  const input = process.argv[2] || 'prospects.csv';
  let prospects;
  try {
    prospects = parseCsv(fs.readFileSync(input, 'utf8'));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
  const out = await checkProspects(prospects, (name) => searchCompanies(name, apiKey));

  writeCsv('results.csv', out);
  console.table(out.map(({ company, verdict, reason }) => ({ company, verdict, reason })));
  console.log('Saved results.csv');
}

main();
