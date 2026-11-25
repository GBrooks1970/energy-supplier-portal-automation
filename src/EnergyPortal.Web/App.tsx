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

interface TariffQuote {
  tariffCode: 'RENEWABLE_FIXED_12M' | 'SMART_EV_RENEWABLE' | 'HEAT_PUMP_RENEWABLE';
  tariffName: string;
  unitRatePence: number;
  offPeakRatePence: number;
  standingChargePencePerDay: number;
  estimatedAnnualPence: number;
  estimatedMonthlyPence: number;
  requiresSmartMeter: boolean;
  eligible: boolean;
  ineligibilityReason: string | null;
}

interface QuoteResponse {
  postcode: string;
  region: string;
  meterType: string;
  annualElectricityKwh: number;
  quotes: TariffQuote[];
}

interface UsageBucket {
  periodLabel: string;
  kwh: number;
  costPence: number;
}

interface UsageAnalytics {
  accountId: string;
  granularity: 'day' | 'week' | 'month';
  totalKwh: number;
  totalCostPence: number;
  buckets: UsageBucket[];
}

interface DirectDebitArrangement {
  accountId: string;
  monthlyAmountPence: number;
  collectionDay: number;
  recommendedAmountPence: number;
  updatedAtUtc: string;
}

interface SolarExportSubmission {
  submissionId: string;
  accountId: string;
  quarter: string;
  generationKwh: number;
  exportKwh: number;
  generationDeltaKwh: number;
  exportDeltaKwh: number;
  totalCreditPence: number;
  newBalancePence: number;
  photoFileName: string;
  photoContentType: string;
  photoSizeBytes: number;
}

interface SolarExportSummary {
  accountId: string;
  fitReference: string;
  generationRatePencePerKwh: number;
  exportRatePencePerKwh: number;
  totalExportCreditPence: number;
  lastGenerationKwh: number;
  lastExportKwh: number;
  submissions: SolarExportSubmission[];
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

  // Phase 2: Public tariff quote & switch calculator
  const [quotePostcode, setQuotePostcode] = useState('SN15 1GH');
  const [quoteMeterType, setQuoteMeterType] = useState<'standard' | 'economy7' | 'smart'>('smart');
  const [quoteAnnualKwh, setQuoteAnnualKwh] = useState('3200');
  const [quoteResult, setQuoteResult] = useState<QuoteResponse | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [switchStatus, setSwitchStatus] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);

  // Phase 2: Smart usage analytics
  const [usageGranularity, setUsageGranularity] = useState<'day' | 'week' | 'month'>('day');
  const [usage, setUsage] = useState<UsageAnalytics | null>(null);

  // Phase 2: Direct Debit management
  const [directDebit, setDirectDebit] = useState<DirectDebitArrangement | null>(null);
  const [ddPounds, setDdPounds] = useState('85.00');
  const [ddDay, setDdDay] = useState('1');
  const [ddStatus, setDdStatus] = useState<string | null>(null);
  const [ddError, setDdError] = useState<string | null>(null);

  // Phase 3: Solar Export / Feed-in Tariff (FiT)
  const [solarSummary, setSolarSummary] = useState<SolarExportSummary | null>(null);
  const [solarQuarter, setSolarQuarter] = useState('2026-Q4');
  const [solarGenKwh, setSolarGenKwh] = useState('4300');
  const [solarExpKwh, setSolarExpKwh] = useState('1950');
  const [solarPhoto, setSolarPhoto] = useState<File | null>(null);
  const [solarIdemKey, setSolarIdemKey] = useState(() => `fit-${Date.now()}`);
  const [solarStatus, setSolarStatus] = useState<string | null>(null);
  const [solarError, setSolarError] = useState<string | null>(null);

  const loadUsage = useCallback(
    async (activeSession: Session, granularity: 'day' | 'week' | 'month') => {
      try {
        const res = await fetch(
          `/api/accounts/${activeSession.accountId}/usage?granularity=${granularity}`,
          { headers: { Authorization: `Bearer ${activeSession.token}` } },
        );
        if (res.ok) {
          setUsage((await res.json()) as UsageAnalytics);
        }
      } catch {
        // Degrade gracefully
      }
    },
    [],
  );

  const loadAccountData = useCallback(
    async (activeSession: Session) => {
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
        const [rdRes, stRes, ddRes, solarRes] = await Promise.all([
          fetch(`/api/accounts/${activeSession.accountId}/readings`, { headers }),
          fetch(`/api/accounts/${activeSession.accountId}/statements`, { headers }),
          fetch(`/api/accounts/${activeSession.accountId}/direct-debit`, { headers }),
          fetch(`/api/accounts/${activeSession.accountId}/solar-export`, { headers }),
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
        if (ddRes.ok) {
          const ddData = (await ddRes.json()) as DirectDebitArrangement;
          setDirectDebit(ddData);
          setDdPounds((ddData.monthlyAmountPence / 100).toFixed(2));
          setDdDay(String(ddData.collectionDay));
        }
        if (solarRes.ok) {
          setSolarSummary((await solarRes.json()) as SolarExportSummary);
        }
      } catch {
        // Handled gracefully without crashing dashboard
      }

      await loadUsage(activeSession, usageGranularity);
    },
    [loadUsage, usageGranularity],
  );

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
    setUsage(null);
    setDirectDebit(null);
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

  async function handleCalculateQuotes(event: React.FormEvent) {
    event.preventDefault();
    setQuoteError(null);
    setSwitchStatus(null);
    setSwitchError(null);

    const annualElectricityKwh = Number.parseInt(quoteAnnualKwh, 10);
    if (Number.isNaN(annualElectricityKwh)) {
      setQuoteError('Enter a valid annual electricity usage in kWh.');
      return;
    }

    try {
      const res = await fetch('/api/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postcode: quotePostcode,
          meterType: quoteMeterType,
          annualElectricityKwh,
        }),
      });
      if (!res.ok) {
        const problem = await res.json().catch(() => null);
        setQuoteError(problem?.detail ?? 'Unable to calculate quotes right now. Please try again.');
        setQuoteResult(null);
        return;
      }
      setQuoteResult((await res.json()) as QuoteResponse);
    } catch {
      setQuoteError('Quote service unreachable. Please try again later.');
    }
  }

  async function handleSwitchTariff(tariffCode: TariffQuote['tariffCode']) {
    if (!session) return;
    setSwitchStatus(null);
    setSwitchError(null);

    try {
      const res = await fetch(`/api/accounts/${session.accountId}/tariff-switch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ tariffCode }),
      });
      if (!res.ok) {
        const problem = await res.json().catch(() => null);
        setSwitchError(problem?.detail ?? 'Could not switch tariff.');
        return;
      }
      const updated = (await res.json()) as AccountSummary;
      setAccount(updated);
      setSwitchStatus(`Tariff switched to ${updated.tariffName}.`);
      await loadUsage(session, usageGranularity);
    } catch {
      setSwitchError('Network error while switching tariff.');
    }
  }

  async function handleUpdateDirectDebit(event: React.FormEvent) {
    event.preventDefault();
    if (!session) return;
    setDdStatus(null);
    setDdError(null);

    const monthlyAmountPence = Math.round(Number.parseFloat(ddPounds) * 100);
    const collectionDay = Number.parseInt(ddDay, 10);

    try {
      const res = await fetch(`/api/accounts/${session.accountId}/direct-debit`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ monthlyAmountPence, collectionDay }),
      });
      if (!res.ok) {
        const problem = await res.json().catch(() => null);
        setDdError(problem?.detail ?? 'Could not update Direct Debit.');
        return;
      }
      const updated = (await res.json()) as DirectDebitArrangement;
      setDirectDebit(updated);
      setDdStatus(
        `Direct Debit updated to ${formatGbp(updated.monthlyAmountPence)}/month on day ${updated.collectionDay}.`,
      );
    } catch {
      setDdError('Network error while updating Direct Debit.');
    }
  }

  async function handleSubmitSolar(event: React.FormEvent) {
    event.preventDefault();
    if (!session) return;
    setSolarStatus(null);
    setSolarError(null);

    if (!solarPhoto) {
      setSolarError('Please select a meter photo (PNG, JPEG, or WebP) before submitting.');
      return;
    }

    const formData = new FormData();
    formData.append('quarter', solarQuarter);
    formData.append('generationKwh', solarGenKwh);
    formData.append('exportKwh', solarExpKwh);
    formData.append('meterPhoto', solarPhoto);

    try {
      const res = await fetch(`/api/accounts/${session.accountId}/solar-export/submissions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.token}`,
          'Idempotency-Key': solarIdemKey,
        },
        body: formData,
      });

      if (!res.ok) {
        const problem = await res.json().catch(() => null);
        setSolarError(problem?.detail ?? 'Could not submit solar export reading.');
        return;
      }

      const created = (await res.json()) as SolarExportSubmission;
      setSolarStatus(
        `Solar submission accepted (${created.submissionId}: ${formatGbp(created.totalCreditPence)} credit applied).`,
      );
      setSolarIdemKey(`fit-${Date.now()}`);
      await loadAccountData(session);
    } catch {
      setSolarError('Network error while uploading solar export reading.');
    }
  }

  const maxBucketKwh = usage ? Math.max(...usage.buckets.map((b) => b.kwh), 1) : 1;

  const quoteSection = (
    <section className="card" aria-labelledby="quote-heading">
      <h2 id="quote-heading">Get a 100% renewable tariff quote</h2>
      {quoteError && (
        <div className="alert" role="alert">
          {quoteError}
        </div>
      )}
      {switchStatus && (
        <div className="status-banner" role="status">
          {switchStatus}
        </div>
      )}
      {switchError && (
        <div className="alert" role="alert">
          {switchError}
        </div>
      )}
      <form onSubmit={handleCalculateQuotes}>
        <div className="grid-two">
          <div className="field">
            <label htmlFor="quote-postcode">UK Postcode</label>
            <input
              id="quote-postcode"
              type="text"
              value={quotePostcode}
              onChange={(e) => setQuotePostcode(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="quote-meter">Meter type</label>
            <select
              id="quote-meter"
              value={quoteMeterType}
              onChange={(e) => setQuoteMeterType(e.target.value as 'standard' | 'economy7' | 'smart')}
            >
              <option value="smart">Smart meter</option>
              <option value="standard">Standard meter</option>
              <option value="economy7">Economy 7</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="quote-kwh">Estimated annual electricity (kWh)</label>
          <input
            id="quote-kwh"
            type="number"
            inputMode="numeric"
            value={quoteAnnualKwh}
            onChange={(e) => setQuoteAnnualKwh(e.target.value)}
            required
          />
        </div>
        <button type="submit" className="btn">
          Calculate quotes
        </button>
      </form>

      {quoteResult && (
        <div data-testid="quote-results">
          <p>
            Quotes for <strong>{quoteResult.postcode}</strong> ({quoteResult.region} region ·{' '}
            {quoteResult.annualElectricityKwh} kWh/year):
          </p>
          <div className="quote-grid">
            {quoteResult.quotes.map((q) => (
              <article key={q.tariffCode} className="quote-card">
                <h3>{q.tariffName}</h3>
                <span className={`badge ${q.eligible ? 'badge-ok' : 'badge-warn'}`}>
                  {q.eligible ? 'Eligible' : 'Smart meter required'}
                </span>
                <div>
                  <strong>{formatGbp(q.estimatedMonthlyPence)}/month</strong> ({formatGbp(q.estimatedAnnualPence)}/year)
                </div>
                <div>
                  {q.unitRatePence}p/kWh peak · {q.offPeakRatePence}p/kWh off-peak · {q.standingChargePencePerDay}p/day
                </div>
                {q.ineligibilityReason && <div>{q.ineligibilityReason}</div>}
                {session && q.eligible && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void handleSwitchTariff(q.tariffCode)}
                  >
                    Switch to {q.tariffName}
                  </button>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );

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
          <>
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
            {quoteSection}
          </>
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

            <div className="grid-two">
              <section className="card" aria-labelledby="usage-heading">
                <h2 id="usage-heading">Smart meter usage analytics</h2>
                <div className="tab-row" role="group" aria-label="Usage granularity">
                  {(['day', 'week', 'month'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      className="tab-btn"
                      aria-pressed={usageGranularity === g}
                      onClick={() => {
                        setUsageGranularity(g);
                        void loadUsage(session, g);
                      }}
                    >
                      {g === 'day' ? 'Day' : g === 'week' ? 'Week' : 'Month'}
                    </button>
                  ))}
                </div>
                {usage && (
                  <div data-testid="usage-summary">
                    <p>
                      Total ({usage.granularity}): <strong>{usage.totalKwh} kWh</strong> ·{' '}
                      <strong>{formatGbp(usage.totalCostPence)}</strong>
                    </p>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Period</th>
                            <th>kWh</th>
                            <th>Cost</th>
                            <th>Relative</th>
                          </tr>
                        </thead>
                        <tbody>
                          {usage.buckets.map((b) => (
                            <tr key={b.periodLabel}>
                              <td>{b.periodLabel}</td>
                              <td>{b.kwh} kWh</td>
                              <td>{formatGbp(b.costPence)}</td>
                              <td>
                                <div className="usage-bar-track" aria-hidden="true">
                                  <div
                                    className="usage-bar-fill"
                                    style={{ width: `${Math.round((b.kwh / maxBucketKwh) * 100)}%` }}
                                  />
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>

              <section className="card" aria-labelledby="dd-heading">
                <h2 id="dd-heading">Monthly Direct Debit</h2>
                {directDebit && (
                  <p data-testid="dd-current">
                    Current: <strong>{formatGbp(directDebit.monthlyAmountPence)}/month</strong> on day{' '}
                    <strong>{directDebit.collectionDay}</strong> (recommended:{' '}
                    {formatGbp(directDebit.recommendedAmountPence)}/month).
                  </p>
                )}
                {ddStatus && (
                  <div className="status-banner" role="status">
                    {ddStatus}
                  </div>
                )}
                {ddError && (
                  <div className="alert" role="alert">
                    {ddError}
                  </div>
                )}
                <form onSubmit={handleUpdateDirectDebit}>
                  <div className="field">
                    <label htmlFor="dd-amount">Monthly Direct Debit (£)</label>
                    <input
                      id="dd-amount"
                      type="number"
                      step="0.01"
                      value={ddPounds}
                      onChange={(e) => setDdPounds(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="dd-day">Collection day (1–28)</label>
                    <input
                      id="dd-day"
                      type="number"
                      min="1"
                      max="28"
                      value={ddDay}
                      onChange={(e) => setDdDay(e.target.value)}
                      required
                    />
                  </div>
                  <button type="submit" className="btn">
                    Update Direct Debit
                  </button>
                </form>
              </section>
            </div>

            {quoteSection}

            <section className="card" aria-labelledby="solar-heading">
              <h2 id="solar-heading">Solar export &amp; Feed-in Tariff (FiT)</h2>
              {solarSummary && (
                <p data-testid="solar-summary">
                  FiT Ref: <strong>{solarSummary.fitReference}</strong> · Rates:{' '}
                  {solarSummary.generationRatePencePerKwh}p/kWh generation,{' '}
                  {solarSummary.exportRatePencePerKwh}p/kWh export · Total credits:{' '}
                  <strong>{formatGbp(solarSummary.totalExportCreditPence)}</strong>
                </p>
              )}
              {solarStatus && (
                <div className="status-banner" role="status">
                  {solarStatus}
                </div>
              )}
              {solarError && (
                <div className="alert" role="alert">
                  {solarError}
                </div>
              )}
              <form onSubmit={handleSubmitSolar}>
                <div className="grid-two">
                  <div className="field">
                    <label htmlFor="solar-quarter">FiT quarter</label>
                    <input
                      id="solar-quarter"
                      type="text"
                      value={solarQuarter}
                      onChange={(e) => setSolarQuarter(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="solar-photo">Meter photo (PNG, JPEG, or WebP)</label>
                    <input
                      id="solar-photo"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => setSolarPhoto(e.target.files?.[0] ?? null)}
                    />
                  </div>
                </div>
                <div className="grid-two">
                  <div className="field">
                    <label htmlFor="solar-gen">Generation reading (kWh)</label>
                    <input
                      id="solar-gen"
                      type="number"
                      inputMode="numeric"
                      value={solarGenKwh}
                      onChange={(e) => setSolarGenKwh(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="solar-exp">Export reading (kWh)</label>
                    <input
                      id="solar-exp"
                      type="number"
                      inputMode="numeric"
                      value={solarExpKwh}
                      onChange={(e) => setSolarExpKwh(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <button type="submit" className="btn">
                  Submit solar reading
                </button>
              </form>
              {solarSummary && solarSummary.submissions.length > 0 && (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Quarter</th>
                        <th>Gen / Export</th>
                        <th>Credit</th>
                        <th>Photo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {solarSummary.submissions.map((sub) => (
                        <tr key={sub.submissionId}>
                          <td>{sub.submissionId}</td>
                          <td>{sub.quarter}</td>
                          <td>
                            +{sub.generationDeltaKwh} / +{sub.exportDeltaKwh} kWh
                          </td>
                          <td>{formatGbp(sub.totalCreditPence)}</td>
                          <td>{sub.photoFileName}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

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
