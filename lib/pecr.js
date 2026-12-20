// UK sender check
// Looks up each prospect on Companies House and labels it:
//   OK_CORPORATE   - active limited company / LLP / PLC whose name and email domain match
//   REVIEW         - found something, but a human should check (unclear match, odd type, personal email)
//   NEEDS_CONSENT  - no matching active company, so treat as a possible sole trader / partnership
//
// Rule of thumb: when unsure, fall to the safer label. "Not found" never becomes "OK".
// This is a screening aid, not legal advice.

const API = 'https://api.company-information.service.gov.uk';

// Company types we treat as "corporate subscribers" under PECR.
// Anything not on this list goes to REVIEW rather than being guessed.
const CORPORATE_TYPES = new Set([
  'ltd',
  'plc',
  'llp',
  'private-unlimited',
  'private-limited-guarant-nsc',
  'private-limited-guarant-nsc-limited-exemption',
]);

const FREE_MAIL = new Set([
  'gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.co.uk', 'outlook.com',
  'live.co.uk', 'yahoo.com', 'yahoo.co.uk', 'icloud.com', 'me.com', 'aol.com', 'btinternet.com',
]);

const GENERIC_INBOXES = new Set([
  'info', 'hello', 'contact', 'enquiries', 'enquiry', 'sales', 'admin', 'office', 'team', 'bookings',
]);

const MATCH_THRESHOLD = 0.8; // how similar two names must be to count as "the same company"

// ---------- name helpers ----------

// "The Smith Plumbing Co. Ltd" -> "smith plumbing"
function normaliseName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !['the', 'and', 'ltd', 'limited', 'plc', 'llp', 'co', 'company', 'uk'].includes(w))
    .join(' ');
}

// Share of words the two names have in common (0 = nothing, 1 = identical)
function nameSimilarity(a, b) {
  const A = new Set(normaliseName(a).split(' ').filter(Boolean));
  const B = new Set(normaliseName(b).split(' ').filter(Boolean));
  if (A.size === 0 || B.size === 0) return 0;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared / new Set([...A, ...B]).size;
}

// Does "smithplumbing.co.uk" look like it belongs to "Smith Plumbing Ltd"?
function domainMatchesName(domain, name) {
  const label = String(domain || '').toLowerCase().split('.')[0].replace(/[^a-z0-9]/g, '');
  const squashed = normaliseName(name).replace(/ /g, '');
  if (!label || !squashed) return false;
  return label.includes(squashed) || squashed.includes(label);
}

function normalisePostcode(pc) {
  return String(pc || '').toUpperCase().replace(/\s+/g, '');
}

// ---------- the decision ----------

// prospect: { company, email, postcode? }
// results:  the "items" array from Companies House search
function classify(prospect, results) {
  const [localPart, domain = ''] = String(prospect.email || '').toLowerCase().split('@');
  const genericInbox = GENERIC_INBOXES.has(localPart);
  const base = { ...prospect, generic_inbox: genericInbox ? 'yes' : 'no' };

  // 1. Only active companies with a close name match count.
  //    Some entries (e.g. registered charities) have no status at all, so keep those for step 3.
  const candidates = (results || [])
    .filter((c) => c.company_status === 'active' || !c.company_status)
    .map((c) => ({ ...c, score: nameSimilarity(prospect.company, c.title) }))
    .filter((c) => c.score >= MATCH_THRESHOLD)
    .sort((a, b) => b.score - a.score);

  if (candidates.length === 0) {
    return { ...base, verdict: 'NEEDS_CONSENT', reason: 'No matching active company on the register - could be a sole trader or partnership' };
  }

  // 2. Several similar companies: use the postcode to pick one, otherwise ask a human
  let match = candidates[0];
  if (candidates.length > 1) {
    const pc = normalisePostcode(prospect.postcode);
    const byPostcode = pc ? candidates.filter((c) => normalisePostcode(c.address_snippet).includes(pc)) : [];
    if (byPostcode.length === 1) {
      match = byPostcode[0];
    } else {
      return { ...base, verdict: 'REVIEW', reason: `${candidates.length} companies with similar names - check which one`, matched_company: candidates.map((c) => c.title).join(' | ') };
    }
  }

  const found = {
    ...base,
    matched_company: match.title,
    company_number: match.company_number,
    company_type: match.company_type,
  };

  // 3. On the register, but with no status we can check
  if (!match.company_status) {
    return { ...found, verdict: 'REVIEW', reason: `Register shows no status for this "${match.company_type}" - check it by hand` };
  }

  // 4. Is it a type we treat as corporate?
  if (!CORPORATE_TYPES.has(match.company_type)) {
    return { ...found, verdict: 'REVIEW', reason: `Company type "${match.company_type}" - check how PECR treats it` };
  }

  // 5. Does the email actually belong to that company?
  if (FREE_MAIL.has(domain)) {
    return { ...found, verdict: 'REVIEW', reason: 'Personal email address (e.g. Gmail) - may be an individual' };
  }
  if (!domainMatchesName(domain, match.title)) {
    return { ...found, verdict: 'REVIEW', reason: 'Company found, but the email domain does not match its name' };
  }

  // 6. A postcode was given and it doesn't match the registered address
  const pc = normalisePostcode(prospect.postcode);
  if (pc && !normalisePostcode(match.address_snippet).includes(pc)) {
    return { ...found, verdict: 'REVIEW', reason: 'Name matches, but the registered postcode is different' };
  }

  return { ...found, verdict: 'OK_CORPORATE', reason: 'Active company on the register; name and domain match' };
}

// ---------- Companies House ----------

async function searchCompanies(name, apiKey) {
  const url = `${API}/search/companies?q=${encodeURIComponent(name)}&items_per_page=10`;
  // Companies House uses Basic auth: the API key is the username, the password is empty
  const auth = Buffer.from(`${apiKey}:`).toString('base64');
  const res = await fetch(url, { headers: { Authorization: `Basic ${auth}` } });
  if (res.status === 401) throw new Error('Companies House rejected the API key (401). Check COMPANIES_HOUSE_API_KEY.');
  if (res.status === 429) throw new Error('Rate limited by Companies House (429). Wait a few minutes and rerun.');
  if (!res.ok) throw new Error(`Companies House error ${res.status}`);
  const data = await res.json();
  return data.items || [];
}

// ---------- CSV (simple: no commas inside values) ----------

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  if (!lines[0]) return [];
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  if (!headers.includes('company')) {
    throw new Error('The CSV needs a "company" column in its first line (company,email,postcode).');
  }
  return lines
    .slice(1)
    .filter((line) => line.replace(/,/g, '').trim())
    .map((line, i) => {
      const cells = line.split(',');
      if (cells.length > headers.length) {
        throw new Error(`Row ${i + 1} has more commas than the header. Values can't contain commas.`);
      }
      return Object.fromEntries(headers.map((h, j) => [h, (cells[j] || '').trim()]));
    });
}

// ---------- checking a list ----------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One queue for every Companies House call this server makes, so two checks running
// at the same time still keep the gap between calls (stays well under the rate limit)
let nextCallAt = 0;
function waitForTurn(gapMs) {
  const now = Date.now();
  const turn = Math.max(now, nextCallAt);
  nextCallAt = turn + gapMs;
  return sleep(turn - now);
}

// search: (companyName) => Promise<Companies House items>
async function checkProspects(prospects, search, gapMs = 600) {
  const out = [];
  for (const p of prospects) {
    await waitForTurn(gapMs);
    try {
      const results = await search(p.company);
      out.push(classify(p, results));
    } catch (err) {
      out.push({ ...p, verdict: 'REVIEW', reason: `Lookup failed: ${err.message}` });
    }
  }
  return out;
}

module.exports = { classify, nameSimilarity, normaliseName, domainMatchesName, searchCompanies, parseCsv, checkProspects };
