'use client';

import { useEffect, useState } from 'react';

type Verdict = 'OK_CORPORATE' | 'REVIEW' | 'NEEDS_CONSENT';

type Result = {
  company: string;
  email: string;
  verdict: Verdict;
  reason: string;
  matched_company?: string;
  company_number?: string;
};

const DEMO_CSV = `company,email,postcode
Matillion,test@matillion.com,M3 5GS
THG,test@thg.com,WA15 0AF
Peak AI,test@peak.ai,M2 3HR
Rudy's Pizza,test@rudyspizza.co.uk,
Ancoats Coffee Co,test@ancoats-coffee.co.uk,M4 5BA
Pollen Bakery,test@pollenbakery.com,
Companio Bakery,test@companiobakery.co.uk,
European Bakery,test@europeanbakery.co.uk,
Trafford Mobile Valeting,trafford.valeting@gmail.com,
Matillion,test.matillion@gmail.com,
`;

export default function Home() {
  const [csv, setCsv] = useState(DEMO_CSV);
  const [results, setResults] = useState<Result[]>([]);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [code, setCode] = useState('');

  useEffect(() => {
    setCode(new URLSearchParams(window.location.search).get('code') ?? '');
  }, []);

  async function check() {
    setChecking(true);
    setError('');
    setResults([]);
    try {
      const res = await fetch('/api/check', { method: 'POST', body: csv, headers: { 'x-access-code': code } });
      const data = await res.json();
      if (res.ok) setResults(data.results);
      else setError(data.error);
    } catch {
      setError('Could not reach the checker. Try again.');
    } finally {
      setChecking(false);
    }
  }

  const count = (verdict: Verdict) => results.filter((r) => r.verdict === verdict).length;

  return (
    <main>
      <header className="top">
        <span className="mark" />
        UK sender check
        <span className="tag">PECR screening</span>
      </header>

      <section className="hero">
        <h1>
          Check before you <em>cold email.</em>
        </h1>
        <p className="lede">
          Paste your prospects. Each one is looked up on the Companies House register and labelled: a company you can
          email, one a person should review, or one that needs consent first.
        </p>
      </section>

      <section className="card">
        <label htmlFor="csv">
          Prospects <span>(CSV: company,email,postcode)</span>
        </label>
        <textarea id="csv" rows={12} value={csv} onChange={(e) => setCsv(e.target.value)} />

        <label htmlFor="code" className="code-label">
          Access code
        </label>
        <input id="code" type="password" value={code} onChange={(e) => setCode(e.target.value)} />

        <div className="actions">
          <button onClick={check} disabled={checking}>
            {checking ? 'Checking…' : 'Check'}
          </button>
          <span className="hint">Takes about 1 second per row.</span>
        </div>
      </section>

      {error && <p className="error">{error}</p>}

      {results.length > 0 && (
        <section className="card">
          <div className="stats">
            <div className="stat OK_CORPORATE">
              <strong>{count('OK_CORPORATE')}</strong>
              <span>OK to email</span>
            </div>
            <div className="stat REVIEW">
              <strong>{count('REVIEW')}</strong>
              <span>Review</span>
            </div>
            <div className="stat NEEDS_CONSENT">
              <strong>{count('NEEDS_CONSENT')}</strong>
              <span>Need consent</span>
            </div>
          </div>
          <p className="summary">
            {`${results.length} checked: ${count('OK_CORPORATE')} OK, ${count('REVIEW')} review, ${count('NEEDS_CONSENT')} need consent`}
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Company</th>
                  <th>Email</th>
                  <th>Verdict</th>
                  <th>Reason</th>
                  <th>Matched company</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => (
                  <tr key={i}>
                    <td data-label="#">{i + 1}</td>
                    <td data-label="Company">{r.company}</td>
                    <td data-label="Email">{r.email}</td>
                    <td data-label="Verdict">
                      <span className={`badge ${r.verdict}`}>{r.verdict}</span>
                    </td>
                    <td data-label="Reason">{r.reason}</td>
                    <td data-label="Matched company">
                      {r.matched_company}
                      {r.company_number && <small>{r.company_number}</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <footer>Screening aid, not legal advice. 'Not found' ≠ sole trader.</footer>
    </main>
  );
}
