import React, { useCallback, useEffect, useState } from 'react';

interface Session {
  token: string;
  accountId: string;
  customerName: string;
}

interface AccountSummary {
  accountId: string;
  customerName: string;
  tariffName: string;
  unitRatePence: number;
  standingChargePencePerDay: number;
  balancePence: number;
}

interface MeterReading {
  readingId: string;
  accountId: string;
  fuel: 'electricity' | 'gas';
  valueKwh: number;
  readingDate: string;
  submittedAtUtc: string;
}

interface Statement {
  statementId: string;
  accountId: string;
  consumptionKwh: number;
  energyChargePence: number;
  standingChargePence: number;
  vatPence: number;
  totalPence: number;
  issuedAtUtc: string;
}

const SESSION_KEY = 'energy_portal_session';

function formatGbp(pence: number): string {
  const negative = pence < 0;
  const abs = Math.abs(pence);
  const pounds = (abs / 100).toFixed(2);
  return negative ? `-£${pounds}` : `£${pounds}`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function App() {
  const [session, setSession] = useState<Session | null>(() => {
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as Session) : null;
    } catch {
      return null;
    }
  });

  const [email, setEmail] = useState('alice.green@example.uk');
  const [password, setPassword] = useState('GreenEnergy!2026');
  const [loginError, setLoginError] = useState<string | null>(null);

  const [account, setAccount] = useState<AccountSummary | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [readings, setReadings] = useState<MeterReading[]>([]);
  const [statements, setStatements] = useState<Statement[]>([]);
  const [balancePence, setBalancePence] = useState<number | null>(null);

  // Meter reading form state
  const [fuel, setFuel] = useState<'electricity' | 'gas'>('electricity');
  const [readingValue, setReadingValue] = useState('');
  const [readingDate, setReadingDate] = useState(todayIso());
  const [isRollover, setIsRollover] = useState(false);
  const [readingIdemKey, setReadingIdemKey] = useState(() => `rd-${Date.now()}`);
  const [readingStatus, setReadingStatus] = useState<string | null>(null);
  const [readingError, setReadingError] = useState<string | null>(null);

  // Payment form state
  const [paymentPounds, setPaymentPounds] = useState('20.00');
  const [paymentToken, setPaymentToken] = useState('tok_visa_4242');
  const [paymentIdemKey, setPaymentIdemKey] = useState(() => `pay-${Date.now()}`);
  const [paymentStatus, setPaymentStatus] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const loadAccountData = useCallback(async (activeSession: Session) => {
    const headers = { Authorization: `Bearer ${activeSession.token}` };
    setAccountError(null);

    try {
      const acctRes = await fetch(`/api/accounts/${activeSession.accountId}`, { headers });
      if (!acctRes.ok) {
        const problem = await acctRes.json().catch(() => null);
        setAccountError(
          problem?.detail ?? 'Unable to load tariff and account summary right now. Please try again later.',
        );
      } else {
        const acctData = (await acctRes.json()) as AccountSummary;
        setAccount(acctData);
        setBalancePence(acctData.balancePence);
      }
    } catch {
      setAccountError('Network error while loading account summary. Please try again later.');
    }

    try {
      const [rdRes, stRes] = await Promise.all([
        fetch(`/api/accounts/${activeSession.accountId}/readings`, { headers }),
        fetch(`/api/accounts/${activeSession.accountId}/statements`, { headers }),
      ]);

      if (rdRes.ok) {
        const rdData = (await rdRes.json()) as { readings: MeterReading[] };
        setReadings(rdData.readings);
      }
      if (stRes.ok) {
        const stData = (await stRes.json()) as { balancePence: number; statements: Statement[] };
        setStatements(stData.statements);
        setBalancePence(stData.balancePence);
      }
    } catch {
      // Handled gracefully without crashing dashboard
    }
  }, []);

  useEffect(() => {
    if (session) {
      void loadAccountData(session);
    }
  }, [session, loadAccountData]);

  async function handleLogin(event: React.FormEvent) {
    event.preventDefault();
    setLoginError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        setLoginError('Invalid email or password. Please check your credentials.');
        return;
      }
      const data = (await res.json()) as Session;
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(data));
      setSession(data);
    } catch {
      setLoginError('Unable to reach the authentication service. Please try again.');
    }
  }

  function handleSignOut() {
    window.localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setAccount(null);
    setReadings([]);
    setStatements([]);
    setBalancePence(null);
  }

  async function handleSubmitReading(event: React.FormEvent) {
    event.preventDefault();
    if (!session) return;
    setReadingStatus(null);
    setReadingError(null);

    const parsedValue = Number.parseInt(readingValue, 10);
    if (Number.isNaN(parsedValue)) {
      setReadingError('Please enter a whole-number meter reading in kWh.');
      return;
    }

    try {
      const res = await fetch(`/api/accounts/${session.accountId}/readings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
          'Idempotency-Key': readingIdemKey,
        },
        body: JSON.stringify({
          fuel,
          valueKwh: parsedValue,
          readingDate,
          isRollover,
        }),
      });

      if (!res.ok) {
        const problem = await res.json().catch(() => null);
        setReadingError(
          problem?.detail ?? 'Could not submit meter reading right now. Your entered value has been kept — please retry.',
        );
        return;
      }

      const created = (await res.json()) as MeterReading;
      setReadingStatus(`Reading received (${created.readingId}: ${created.valueKwh} kWh ${created.fuel}).`);
      setReadingValue('');
      setIsRollover(false);
      setReadingIdemKey(`rd-${Date.now()}`);
      await loadAccountData(session);
    } catch {
      setReadingError('Network connection lost. Your entered reading has been kept — please retry when back online.');
    }
  }

  async function handleSubmitPayment(event: React.FormEvent) {
    event.preventDefault();
    if (!session) return;
    setPaymentStatus(null);
    setPaymentError(null);

    const parsedPounds = Number.parseFloat(paymentPounds);
    if (Number.isNaN(parsedPounds) || parsedPounds <= 0) {
      setPaymentError('Enter a valid payment amount in GBP.');
      return;
    }

    const amountPence = Math.round(parsedPounds * 100);

    try {
      const res = await fetch(`/api/accounts/${session.accountId}/payments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
          'Idempotency-Key': paymentIdemKey,
        },
        body: JSON.stringify({ amountPence, paymentToken }),
      });

      if (!res.ok) {
        const problem = await res.json().catch(() => null);
        setPaymentError(
          problem?.detail ?? 'Payment could not be processed. Your balance has not been changed — please retry.',
        );
        return;
      }

      const receipt = (await res.json()) as { paymentId: string; amountPence: number; newBalancePence: number };
      setPaymentStatus(
        `Payment received (${receipt.paymentId}: ${formatGbp(receipt.amountPence)}). New balance: ${formatGbp(receipt.newBalancePence)}.`,
      );
      setPaymentIdemKey(`pay-${Date.now()}`);
      await loadAccountData(session);
    } catch {
      setPaymentError('Payment gateway unreachable. Your balance has not been changed — please retry.');
    }
  }

  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <h1 className="brand-title">UK Renewable Energy Portal</h1>
          {session && (
            <button type="button" className="btn btn-secondary" onClick={handleSignOut}>
              Sign out
            </button>
          )}
        </div>
      </header>

      <main className="app-main">
        {!session ? (
          <section className="card" aria-labelledby="login-heading">
            <h2 id="login-heading">Sign in to your energy account</h2>
            {loginError && (
              <div className="alert" role="alert">
                {loginError}
              </div>
            )}
            <form onSubmit={handleLogin}>
              <div className="field">
                <label htmlFor="login-email">Email address</label>
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="login-password">Password</label>
                <input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn">
                Sign in
              </button>
            </form>
          </section>
        ) : (
          <>
            <section className="card" aria-labelledby="summary-heading">
              <h2 id="summary-heading">Account overview — {session.customerName}</h2>
              {accountError && (
                <div className="alert" role="alert">
                  {accountError}
                </div>
              )}
              <div className="summary-grid">
                <div className="metric">
                  <span className="metric-label">Account number</span>
                  <span className="metric-value" data-testid="account-id">
                    {session.accountId}
                  </span>
                </div>
                <div className="metric">
                  <span className="metric-label">Current balance</span>
                  <span className="metric-value" data-testid="current-balance">
                    {balancePence !== null ? formatGbp(balancePence) : 'Unavailable'}
                  </span>
                </div>
                <div className="metric">
                  <span className="metric-label">Tariff</span>
                  <span className="metric-value" data-testid="tariff-name">
                    {account ? account.tariffName : 'Unavailable'}
                  </span>
                </div>
                <div className="metric">
                  <span className="metric-label">Unit / standing rate</span>
                  <span className="metric-value">
                    {account ? `${account.unitRatePence}p/kWh · ${account.standingChargePencePerDay}p/day` : '—'}
                  </span>
                </div>
              </div>
            </section>

            <div className="grid-two">
              <section className="card" aria-labelledby="reading-heading">
                <h2 id="reading-heading">Submit a meter reading</h2>
                {readingStatus && (
                  <div className="status-banner" role="status">
                    {readingStatus}
                  </div>
                )}
                {readingError && (
                  <div className="alert" role="alert">
                    {readingError}
                  </div>
                )}
                <form onSubmit={handleSubmitReading}>
                  <div className="field">
                    <label htmlFor="reading-fuel">Fuel type</label>
                    <select
                      id="reading-fuel"
                      value={fuel}
                      onChange={(e) => setFuel(e.target.value as 'electricity' | 'gas')}
                    >
                      <option value="electricity">Electricity</option>
                      <option value="gas">Gas</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="reading-kwh">Meter reading (kWh)</label>
                    <input
                      id="reading-kwh"
                      type="number"
                      inputMode="numeric"
                      value={readingValue}
                      onChange={(e) => setReadingValue(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="reading-date">Reading date</label>
                    <input
                      id="reading-date"
                      type="date"
                      value={readingDate}
                      onChange={(e) => setReadingDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="checkbox-row">
                    <input
                      id="reading-rollover"
                      type="checkbox"
                      checked={isRollover}
                      onChange={(e) => setIsRollover(e.target.checked)}
                    />
                    <label htmlFor="reading-rollover">Verified 5-digit meter rollover</label>
                  </div>
                  <button type="submit" className="btn">
                    Submit reading
                  </button>
                </form>
              </section>

              <section className="card" aria-labelledby="payment-heading">
                <h2 id="payment-heading">Make a one-off payment</h2>
                {paymentStatus && (
                  <div className="status-banner" role="status">
                    {paymentStatus}
                  </div>
                )}
                {paymentError && (
                  <div className="alert" role="alert">
                    {paymentError}
                  </div>
                )}
                <form onSubmit={handleSubmitPayment}>
                  <div className="field">
                    <label htmlFor="payment-amount">Payment amount (£)</label>
                    <input
                      id="payment-amount"
                      type="number"
                      step="0.01"
                      min="1.00"
                      value={paymentPounds}
                      onChange={(e) => setPaymentPounds(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="payment-token">Payment card token</label>
                    <input
                      id="payment-token"
                      type="text"
                      value={paymentToken}
                      onChange={(e) => setPaymentToken(e.target.value)}
                      required
                    />
                  </div>
                  <button type="submit" className="btn">
                    Pay now
                  </button>
                </form>
              </section>
            </div>

            <section className="card" aria-labelledby="statements-heading">
              <h2 id="statements-heading">Billing statements</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Statement</th>
                      <th>Consumption</th>
                      <th>Energy</th>
                      <th>Standing</th>
                      <th>VAT (5%)</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {statements.map((s) => (
                      <tr key={s.statementId}>
                        <td>{s.statementId}</td>
                        <td>{s.consumptionKwh} kWh</td>
                        <td>{formatGbp(s.energyChargePence)}</td>
                        <td>{formatGbp(s.standingChargePence)}</td>
                        <td>{formatGbp(s.vatPence)}</td>
                        <td>{formatGbp(s.totalPence)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card" aria-labelledby="history-heading">
              <h2 id="history-heading">Meter reading history</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Fuel</th>
                      <th>Reading</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {readings.map((r) => (
                      <tr key={r.readingId}>
                        <td>{r.readingId}</td>
                        <td>{r.fuel}</td>
                        <td>{r.valueKwh} kWh</td>
                        <td>{r.readingDate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}
