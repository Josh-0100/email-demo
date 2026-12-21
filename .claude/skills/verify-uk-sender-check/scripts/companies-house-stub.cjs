const fs = require('node:fs');

const REGISTER = {
  matillion: [
    {
      title: 'MATILLION LIMITED',
      company_status: 'active',
      company_type: 'ltd',
      company_number: '07474948',
      address_snippet: '3 Hardman Street, Manchester, M3 5GS',
    },
  ],
  'peak ai': [
    {
      title: 'PEAK AI LIMITED',
      company_status: 'active',
      company_type: 'ltd',
      company_number: '09307701',
      address_snippet: '22 Bishopsgate, London, EC2N 4BQ',
    },
  ],
  'european bakery': [
    {
      title: 'EUROPEAN BAKERY LTD',
      company_status: 'dissolved',
      company_type: 'ltd',
      company_number: '10988947',
      address_snippet: 'Manchester, M8 8AA',
    },
  ],
};

const realFetch = globalThis.fetch;
const callLog = process.env.CH_STUB_LOG;

async function stubFetch(input, init) {
  const url = new URL(String(input && input.url ? input.url : input));
  if (url.hostname !== 'api.company-information.service.gov.uk') return realFetch(input, init);
  const query = (url.searchParams.get('q') || '').trim().toLowerCase();
  if (callLog) fs.appendFileSync(callLog, `${Date.now()} ${query}\n`);
  return Response.json({ items: REGISTER[query] || [] });
}

Object.defineProperty(globalThis, 'fetch', { get: () => stubFetch, set: () => {}, configurable: false });
