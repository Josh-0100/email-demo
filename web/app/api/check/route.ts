import { checkProspects, parseCsv, searchCompanies } from '../../../../lib/pecr.js';

const MAX_PROSPECTS = 25;

export async function POST(request: Request) {
  const accessCode = process.env.ACCESS_CODE;
  if (!accessCode) {
    return Response.json({ error: 'Server is missing ACCESS_CODE' }, { status: 500 });
  }
  if (request.headers.get('x-access-code') !== accessCode) {
    return Response.json({ error: 'Access code needed. Use the full link you were sent.' }, { status: 401 });
  }

  const apiKey = process.env.COMPANIES_HOUSE_API_KEY;
  if (!apiKey) {
    return Response.json({ error: 'Server is missing COMPANIES_HOUSE_API_KEY' }, { status: 500 });
  }

  let prospects;
  try {
    prospects = parseCsv(await request.text());
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
  if (prospects.length === 0) {
    return Response.json(
      { error: 'No prospects found. Paste a CSV with a company,email,postcode header and at least one row.' },
      { status: 400 },
    );
  }
  if (prospects.length > MAX_PROSPECTS) {
    return Response.json(
      { error: `Too many prospects: got ${prospects.length}, the limit is ${MAX_PROSPECTS} per check. Split the list.` },
      { status: 400 },
    );
  }

  const results = await checkProspects(prospects, (name: string) => searchCompanies(name, apiKey), 600);
  return Response.json({ results });
}
