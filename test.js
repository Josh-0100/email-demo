// Run with: node --test
// These use fake Companies House results, so no API key or internet is needed.
const test = require('node:test');
const assert = require('node:assert');
const { classify, nameSimilarity, parseCsv, checkProspects } = require('./lib/pecr');

const ltd = (title, extra = {}) => ({
  title, company_status: 'active', company_type: 'ltd', company_number: '01234567',
  address_snippet: '1 High Street, Manchester, M1 1AA', ...extra,
});

test('limited company with matching domain is OK', () => {
  const r = classify({ company: 'Smith Plumbing', email: 'jo@smithplumbing.co.uk' }, [ltd('SMITH PLUMBING LTD')]);
  assert.equal(r.verdict, 'OK_CORPORATE');
});

test('no match on the register means consent needed', () => {
  const r = classify({ company: 'Smith Plumbing', email: 'jo@smithplumbing.co.uk' }, []);
  assert.equal(r.verdict, 'NEEDS_CONSENT');
});

test('dissolved company does not count', () => {
  const r = classify({ company: 'Smith Plumbing', email: 'jo@smithplumbing.co.uk' }, [ltd('SMITH PLUMBING LTD', { company_status: 'dissolved' })]);
  assert.equal(r.verdict, 'NEEDS_CONSENT');
});

test('a similar-but-different name is not a match', () => {
  const r = classify({ company: 'Smith Plumbing', email: 'jo@smithplumbing.co.uk' }, [ltd('SMITH PLUMBING AND HEATING SERVICES LTD')]);
  assert.equal(r.verdict, 'NEEDS_CONSENT');
});

test('gmail address goes to review even if the company exists', () => {
  const r = classify({ company: 'Smith Plumbing', email: 'smithplumbing@gmail.com' }, [ltd('SMITH PLUMBING LTD')]);
  assert.equal(r.verdict, 'REVIEW');
});

test('domain that does not match the company goes to review', () => {
  const r = classify({ company: 'Smith Plumbing', email: 'jo@bobsbathrooms.co.uk' }, [ltd('SMITH PLUMBING LTD')]);
  assert.equal(r.verdict, 'REVIEW');
});

test('two similar companies, postcode picks the right one', () => {
  const results = [
    ltd('SMITH PLUMBING LTD', { address_snippet: '1 High St, Manchester, M1 1AA' }),
    ltd('SMITH PLUMBING LIMITED', { company_number: '07654321', address_snippet: '9 Low Rd, Leeds, LS1 2BB' }),
  ];
  const r = classify({ company: 'Smith Plumbing', email: 'jo@smithplumbing.co.uk', postcode: 'm1 1aa' }, results);
  assert.equal(r.verdict, 'OK_CORPORATE');
  assert.equal(r.company_number, '01234567');
});

test('two similar companies and no postcode goes to review', () => {
  const results = [ltd('SMITH PLUMBING LTD'), ltd('SMITH PLUMBING LIMITED', { company_number: '07654321' })];
  const r = classify({ company: 'Smith Plumbing', email: 'jo@smithplumbing.co.uk' }, results);
  assert.equal(r.verdict, 'REVIEW');
});

test('unusual company type goes to review', () => {
  const r = classify({ company: 'Smith Partners', email: 'jo@smithpartners.co.uk' }, [ltd('SMITH PARTNERS', { company_type: 'limited-partnership' })]);
  assert.equal(r.verdict, 'REVIEW');
});

test('generic inbox is flagged', () => {
  const r = classify({ company: 'Smith Plumbing', email: 'info@smithplumbing.co.uk' }, [ltd('SMITH PLUMBING LTD')]);
  assert.equal(r.generic_inbox, 'yes');
});

test('"Ltd", "&" and punctuation are ignored when comparing names', () => {
  assert.equal(nameSimilarity('Smith & Sons Ltd.', 'SMITH AND SONS LIMITED'), 1);
});

// Companies House returns registered charities with no company_status and no address_snippet
const charity = {
  title: 'THE BREASTFEEDING COMPANION', company_number: 'CE026418', company_type: 'charitable-incorporated-organisation',
};

test('registered charity with no status goes to review, not consent', () => {
  const r = classify({ company: 'The Breastfeeding Companion', email: 'hello@breastfeedingcompanion.org', postcode: 'M1 1AA' }, [charity]);
  assert.equal(r.verdict, 'REVIEW');
  assert.equal(r.company_number, 'CE026418');
  assert.match(r.reason, /no status/);
  assert.match(r.reason, /charitable-incorporated-organisation/);
});

test('postcode picks the active company over a charity with no address', () => {
  const results = [charity, ltd('BREASTFEEDING COMPANION LTD', { address_snippet: '1 High St, Manchester, M1 1AA' })];
  const r = classify({ company: 'The Breastfeeding Companion', email: 'hello@breastfeedingcompanion.co.uk', postcode: 'M1 1AA' }, results);
  assert.equal(r.verdict, 'OK_CORPORATE');
  assert.equal(r.company_number, '01234567');
});

test('parseCsv maps cells to header names and fills a missing postcode with ""', () => {
  const csv = 'email,company,postcode\njo@smithplumbing.co.uk,Smith Plumbing,M1 1AA\nbob@gmail.com,Bob Builds,\nann@annsflowers.co.uk,Ann Flowers\n';
  assert.deepEqual(parseCsv(csv), [
    { company: 'Smith Plumbing', email: 'jo@smithplumbing.co.uk', postcode: 'M1 1AA' },
    { company: 'Bob Builds', email: 'bob@gmail.com', postcode: '' },
    { company: 'Ann Flowers', email: 'ann@annsflowers.co.uk', postcode: '' },
  ]);
});

test('parseCsv handles Windows line endings and blank lines', () => {
  const csv = 'company,email,postcode\r\nSmith Plumbing,jo@smithplumbing.co.uk,M1 1AA\r\n\r\nBob Builds,bob@gmail.com,\r\n';
  assert.deepEqual(parseCsv(csv), [
    { company: 'Smith Plumbing', email: 'jo@smithplumbing.co.uk', postcode: 'M1 1AA' },
    { company: 'Bob Builds', email: 'bob@gmail.com', postcode: '' },
  ]);
});

test('parseCsv gives no prospects for a header with no rows, or empty text', () => {
  assert.deepEqual(parseCsv('company,email,postcode\n'), []);
  assert.deepEqual(parseCsv(''), []);
});

const smith = { company: 'Smith Plumbing', email: 'jo@smithplumbing.co.uk', postcode: '' };
const nobody = { company: 'Nobody Trading', email: 'al@nobodytrading.co.uk', postcode: '' };
const broken = { company: 'Broken Search', email: 'cy@brokensearch.co.uk', postcode: '' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('checkProspects keeps the input order, even when an earlier lookup is slower', async () => {
  const search = async (name) => {
    if (name === 'Smith Plumbing') {
      await sleep(30);
      return [ltd('SMITH PLUMBING LTD')];
    }
    return [];
  };
  const out = await checkProspects([smith, nobody], search, 0);
  assert.deepEqual(out.map((r) => [r.company, r.verdict]), [
    ['Smith Plumbing', 'OK_CORPORATE'],
    ['Nobody Trading', 'NEEDS_CONSENT'],
  ]);
});

test('checkProspects turns a failed lookup into REVIEW and carries on', async () => {
  const search = async (name) => {
    if (name === 'Broken Search') throw new Error('Companies House error 500');
    return [ltd('SMITH PLUMBING LTD')];
  };
  const out = await checkProspects([broken, smith], search, 0);
  assert.deepEqual(out[0], { ...broken, verdict: 'REVIEW', reason: 'Lookup failed: Companies House error 500' });
  assert.equal(out[1].verdict, 'OK_CORPORATE');
});

test('checkProspects waits gapMs between Companies House calls', async () => {
  const calledAt = [];
  const search = async () => {
    calledAt.push(Date.now());
    return [];
  };
  await checkProspects([smith, nobody, broken], search, 50);
  assert.equal(calledAt.length, 3);
  assert.ok(calledAt[1] - calledAt[0] >= 45, `gap was ${calledAt[1] - calledAt[0]}ms`);
  assert.ok(calledAt[2] - calledAt[1] >= 45, `gap was ${calledAt[2] - calledAt[1]}ms`);
});

test('checkProspects keeps the gap across checks running at the same time', async () => {
  const calledAt = [];
  const search = async () => {
    calledAt.push(Date.now());
    return [];
  };
  await Promise.all([checkProspects([smith, nobody], search, 50), checkProspects([broken, smith], search, 50)]);
  calledAt.sort((a, b) => a - b);
  for (let i = 1; i < calledAt.length; i++) {
    assert.ok(calledAt[i] - calledAt[i - 1] >= 45, `gap was ${calledAt[i] - calledAt[i - 1]}ms`);
  }
});

test('parseCsv reads headers in any case', () => {
  assert.deepEqual(parseCsv('Company,Email,Postcode\nMatillion,test@matillion.com,M3 5GS'), [
    { company: 'Matillion', email: 'test@matillion.com', postcode: 'M3 5GS' },
  ]);
});

test('parseCsv skips rows that are empty or only commas', () => {
  const csv = 'company,email,postcode\nAcme,a@acme.co.uk,\n,,\n   \n';
  assert.deepEqual(parseCsv(csv), [{ company: 'Acme', email: 'a@acme.co.uk', postcode: '' }]);
});

test('parseCsv rejects a CSV with no company column', () => {
  assert.throws(() => parseCsv('name,email\nAcme,a@acme.co.uk'), /company/);
});

test('parseCsv rejects a row with more cells than the header (a comma inside a value)', () => {
  const csv = 'company,email,postcode\n"Smith, Jones & Co Ltd",x@smithjones.co.uk,M1 1AA';
  assert.throws(() => parseCsv(csv), /Row 1/);
});
