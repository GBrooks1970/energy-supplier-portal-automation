import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  SESSION_KEY,
  formatGbp,
  newIdempotencyKey,
  parseJsonSafe,
  todayIso,
  type AccountSummary,
  type DirectDebitArrangement,
  type MeterReading,
  type ProblemPayload,
  type QuoteResponse,
  type Session,
  type SolarExportSubmission,
  type SolarExportSummary,
  type Statement,
  type TariffQuote,
  type UsageAnalytics,
} from './api';

interface QuoteSectionProps {
  session: Session | null;
  onTariffSwitched?: (updated: AccountSummary) => void;
}

function QuoteSection({ session, onTariffSwitched }: QuoteSectionProps) {
  const [quotePostcode, setQuotePostcode] = useState('SN15 1GH');
  const [quoteMeterType, setQuoteMeterType] = useState<'standard' | 'economy7' | 'smart'>('smart');
  const [quoteAnnualKwh, setQuoteAnnualKwh] = useState('3200');
  const [quoteResult, setQuoteResult] = useState<QuoteResponse | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [switchStatus, setSwitchStatus] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);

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
        const parsed = await parseJsonSafe<ProblemPayload>(res);
        setQuoteError(
          parsed.ok && parsed.data.detail
            ? parsed.data.detail
            : 'Unable to calculate quotes right now (malformed or unavailable quote service response). Please try again.',
        );
        setQuoteResult(null);
        return;
      }
      const parsed = await parseJsonSafe<QuoteResponse>(res);
      if (!parsed.ok) {
        setQuoteError('Received malformed quote data from the server. Please try again.');
        setQuoteResult(null);
        return;
      }
      setQuoteResult(parsed.data);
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
        body: JSON.stringify({
          tariffCode,
          ...(quoteResult?.postcode ? { postcode: quoteResult.postcode } : {}),
        }),
      });
      if (!res.ok) {
        const parsed = await parseJsonSafe<ProblemPayload>(res);
        setSwitchError(parsed.ok && parsed.data.detail ? parsed.data.detail : 'Could not switch tariff.');
        return;
      }
      const parsed = await parseJsonSafe<AccountSummary>(res);
      if (!parsed.ok) {
        setSwitchError('Received malformed tariff switch response.');
        return;
      }
      setSwitchStatus(`Tariff switched to ${parsed.data.tariffName}.`);
      onTariffSwitched?.(parsed.data);
    } catch {
      setSwitchError('Network error while switching tariff.');
    }
  }

  return (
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
}

interface AuthenticatedDashboardProps {
  session: Session;
}

function AuthenticatedDashboard({ session }: AuthenticatedDashboardProps) {
  const [account, setAccount] = useState<AccountSummary | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [readings, setReadings] = useState<MeterReading[]>([]);
  const [readingsLoadError, setReadingsLoadError] = useState<string | null>(null);
  const [statements, setStatements] = useState<Statement[]>([]);
  const [statementsLoadError, setStatementsLoadError] = useState<string | null>(null);
  const [balancePence, setBalancePence] = useState<number | null>(null);

  // Meter reading form state
  const [fuel, setFuel] = useState<'electricity' | 'gas'>('electricity');
  const [readingValue, setReadingValue] = useState('');
  const [readingDate, setReadingDate] = useState(todayIso());
  const [isRollover, setIsRollover] = useState(false);
  const [readingIdemKey, setReadingIdemKey] = useState(() => newIdempotencyKey('rd'));
  const [readingStatus, setReadingStatus] = useState<string | null>(null);
  const [readingError, setReadingError] = useState<string | null>(null);

  // Payment form state
  const [paymentPounds, setPaymentPounds] = useState('20.00');
  const [paymentToken, setPaymentToken] = useState('tok_visa_4242');
  const [paymentIdemKey, setPaymentIdemKey] = useState(() => newIdempotencyKey('pay'));
  const [paymentStatus, setPaymentStatus] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Smart usage analytics
  const [usageGranularity, setUsageGranularity] = useState<'day' | 'week' | 'month'>('day');
  const [usage, setUsage] = useState<UsageAnalytics | null>(null);
  const [usageError, setUsageError] = useState<string | null>(null);

  // Direct Debit management
  const [directDebit, setDirectDebit] = useState<DirectDebitArrangement | null>(null);
  const [ddPounds, setDdPounds] = useState('85.00');
  const [ddDay, setDdDay] = useState('1');
  const [ddStatus, setDdStatus] = useState<string | null>(null);
  const [ddError, setDdError] = useState<string | null>(null);
  const ddInitializedRef = useRef(false);

  // Solar Export / Feed-in Tariff (FiT)
  const [solarSummary, setSolarSummary] = useState<SolarExportSummary | null>(null);
  const [solarQuarter, setSolarQuarter] = useState('2026-Q4');
  const [solarGenKwh, setSolarGenKwh] = useState('');
  const [solarExpKwh, setSolarExpKwh] = useState('');
  const [solarPhoto, setSolarPhoto] = useState<File | null>(null);
  const [solarIdemKey, setSolarIdemKey] = useState(() => newIdempotencyKey('fit'));
  const [solarStatus, setSolarStatus] = useState<string | null>(null);
  const [solarError, setSolarError] = useState<string | null>(null);
  const solarInitializedRef = useRef(false);
  const solarFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadUsage = useCallback(
    async (granularity: 'day' | 'week' | 'month') => {
      setUsageError(null);
      try {
        const res = await fetch(
          `/api/accounts/${session.accountId}/usage?granularity=${granularity}`,
          { headers: { Authorization: `Bearer ${session.token}` } },
        );
        if (!res.ok) {
          const parsed = await parseJsonSafe<ProblemPayload>(res);
          setUsageError(
            parsed.ok && parsed.data.detail
              ? parsed.data.detail
              : 'Unable to load smart meter usage analytics right now.',
          );
          return;
        }
        const parsed = await parseJsonSafe<UsageAnalytics>(res);
        if (!parsed.ok) {
          setUsageError('Received malformed usage analytics data.');
          return;
        }
        setUsage(parsed.data);
      } catch {
        setUsageError('Network error while loading usage analytics.');
      }
    },
    [session],
  );

  const loadAccountData = useCallback(async () => {
    const headers = { Authorization: `Bearer ${session.token}` };
    setAccountError(null);
    setReadingsLoadError(null);
    setStatementsLoadError(null);

    const fetchAccount = async () => {
      try {
        const acctRes = await fetch(`/api/accounts/${session.accountId}`, { headers });
        if (!acctRes.ok) {
          const parsed = await parseJsonSafe<ProblemPayload>(acctRes);
          setAccountError(
            parsed.ok && parsed.data.detail
              ? parsed.data.detail
              : 'Unable to load tariff and account summary (malformed or unavailable downstream response). Please try again later.',
          );
          return;
        }
        const parsed = await parseJsonSafe<AccountSummary>(acctRes);
        if (!parsed.ok) {
          setAccountError(
            'Unable to parse tariff and account summary (malformed downstream JSON). Please try again later.',
          );
          return;
        }
        setAccount(parsed.data);
        setBalancePence(parsed.data.balancePence);
      } catch {
        setAccountError('Network error while loading account summary. Please try again later.');
      }
    };

    const fetchReadings = async () => {
      try {
        const rdRes = await fetch(`/api/accounts/${session.accountId}/readings`, { headers });
        if (!rdRes.ok) {
          setReadingsLoadError('Unable to load meter reading history right now.');
          return;
        }
        const parsed = await parseJsonSafe<{ readings: MeterReading[] }>(rdRes);
        if (!parsed.ok) {
          setReadingsLoadError('Received malformed meter reading history response.');
          return;
        }
        setReadings(parsed.data.readings);
      } catch {
        setReadingsLoadError('Network error while loading meter reading history.');
      }
    };

    const fetchStatements = async () => {
      try {
        const stRes = await fetch(`/api/accounts/${session.accountId}/statements`, { headers });
        if (!stRes.ok) {
          setStatementsLoadError('Unable to load billing statements right now.');
          return;
        }
        const parsed = await parseJsonSafe<{ balancePence: number; statements: Statement[] }>(stRes);
        if (!parsed.ok) {
          setStatementsLoadError('Received malformed billing statements response.');
          return;
        }
        setStatements(parsed.data.statements);
        setBalancePence(parsed.data.balancePence);
      } catch {
        setStatementsLoadError('Network error while loading billing statements.');
      }
    };

    const fetchDirectDebit = async () => {
      try {
        const ddRes = await fetch(`/api/accounts/${session.accountId}/direct-debit`, { headers });
        if (!ddRes.ok) {
          setDdError('Unable to load Direct Debit details right now.');
          return;
        }
        const parsed = await parseJsonSafe<DirectDebitArrangement>(ddRes);
        if (!parsed.ok) {
          setDdError('Received malformed Direct Debit response.');
          return;
        }
        setDirectDebit(parsed.data);
        if (!ddInitializedRef.current) {
          setDdPounds((parsed.data.monthlyAmountPence / 100).toFixed(2));
          setDdDay(String(parsed.data.collectionDay));
          ddInitializedRef.current = true;
        }
      } catch {
        setDdError('Network error while loading Direct Debit details.');
      }
    };

    const fetchSolar = async () => {
      try {
        const solarRes = await fetch(`/api/accounts/${session.accountId}/solar-export`, { headers });
        if (!solarRes.ok) {
          setSolarError('Unable to load Solar Export summary right now.');
          return;
        }
        const parsed = await parseJsonSafe<SolarExportSummary>(solarRes);
        if (!parsed.ok) {
          setSolarError('Received malformed Solar Export summary response.');
          return;
        }
        setSolarSummary(parsed.data);
        if (!solarInitializedRef.current) {
          setSolarGenKwh(String(parsed.data.lastGenerationKwh + 100));
          setSolarExpKwh(String(parsed.data.lastExportKwh + 50));
          solarInitializedRef.current = true;
        }
      } catch {
        setSolarError('Network error while loading Solar Export summary.');
      }
    };

    await Promise.all([
      fetchAccount(),
      fetchReadings(),
      fetchStatements(),
      fetchDirectDebit(),
      fetchSolar(),
    ]);
  }, [session]);

  useEffect(() => {
    void loadAccountData();
  }, [loadAccountData]);

  useEffect(() => {
    void loadUsage(usageGranularity);
  }, [loadUsage, usageGranularity]);

  async function handleSubmitReading(event: React.FormEvent) {
    event.preventDefault();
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
        const parsed = await parseJsonSafe<ProblemPayload>(res);
        setReadingError(
          parsed.ok && parsed.data.detail
            ? parsed.data.detail
            : 'Could not submit meter reading right now. Your entered value has been kept — please retry.',
        );
        return;
      }

      const parsed = await parseJsonSafe<MeterReading>(res);
      if (!parsed.ok) {
        setReadingError('Received malformed confirmation from billing service. Please verify your reading history.');
        return;
      }

      const created = parsed.data;
      setReadingStatus(`Reading received (${created.readingId}: ${created.valueKwh} kWh ${created.fuel}).`);
      setReadingValue('');
      setIsRollover(false);
      setReadingIdemKey(newIdempotencyKey('rd'));
      await loadAccountData();
    } catch {
      setReadingError('Network connection lost. Your entered reading has been kept — please retry when back online.');
    }
  }

  async function handleSubmitPayment(event: React.FormEvent) {
    event.preventDefault();
    setPaymentStatus(null);
    setPaymentError(null);

    const parsedPounds = Number.parseFloat(paymentPounds);
    if (!Number.isFinite(parsedPounds) || Number.isNaN(parsedPounds) || parsedPounds <= 0) {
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
        const parsed = await parseJsonSafe<ProblemPayload>(res);
        setPaymentError(
          parsed.ok && parsed.data.detail
            ? parsed.data.detail
            : 'Payment could not be processed. Your balance has not been changed — please retry.',
        );
        return;
      }

      const parsed = await parseJsonSafe<{ paymentId: string; amountPence: number; newBalancePence: number }>(res);
      if (!parsed.ok) {
        setPaymentError('Received malformed payment receipt. Please refresh to check your balance.');
        return;
      }

      const receipt = parsed.data;
      setPaymentStatus(
        `Payment received (${receipt.paymentId}: ${formatGbp(receipt.amountPence)}). New balance: ${formatGbp(receipt.newBalancePence)}.`,
      );
      setPaymentIdemKey(newIdempotencyKey('pay'));
      await loadAccountData();
    } catch {
      setPaymentError('Payment gateway unreachable. Your balance has not been changed — please retry.');
    }
  }

  async function handleUpdateDirectDebit(event: React.FormEvent) {
    event.preventDefault();
    setDdStatus(null);
    setDdError(null);

    const parsedPounds = Number.parseFloat(ddPounds);
    if (!Number.isFinite(parsedPounds) || Number.isNaN(parsedPounds)) {
      setDdError('Enter a valid monthly Direct Debit amount in GBP.');
      return;
    }

    const collectionDay = Number.parseInt(ddDay, 10);
    if (!Number.isFinite(collectionDay) || Number.isNaN(collectionDay)) {
      setDdError('Enter a valid Direct Debit collection day between 1 and 28.');
      return;
    }

    const monthlyAmountPence = Math.round(parsedPounds * 100);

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
        const parsed = await parseJsonSafe<ProblemPayload>(res);
        setDdError(parsed.ok && parsed.data.detail ? parsed.data.detail : 'Could not update Direct Debit.');
        return;
      }
      const parsed = await parseJsonSafe<DirectDebitArrangement>(res);
      if (!parsed.ok) {
        setDdError('Received malformed Direct Debit confirmation.');
        return;
      }
      const updated = parsed.data;
      setDirectDebit(updated);
      setDdPounds((updated.monthlyAmountPence / 100).toFixed(2));
      setDdDay(String(updated.collectionDay));
      setDdStatus(
        `Direct Debit updated to ${formatGbp(updated.monthlyAmountPence)}/month on day ${updated.collectionDay}.`,
      );
    } catch {
      setDdError('Network error while updating Direct Debit.');
    }
  }

  async function handleSubmitSolar(event: React.FormEvent) {
    event.preventDefault();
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
        const parsed = await parseJsonSafe<ProblemPayload>(res);
        setSolarError(
          parsed.ok && parsed.data.detail ? parsed.data.detail : 'Could not submit solar export reading.',
        );
        return;
      }

      const parsed = await parseJsonSafe<SolarExportSubmission>(res);
      if (!parsed.ok) {
        setSolarError('Received malformed solar submission confirmation.');
        return;
      }

      const created = parsed.data;
      setSolarStatus(
        `Solar submission accepted (${created.submissionId}: ${formatGbp(created.totalCreditPence)} credit applied).`,
      );
      setSolarPhoto(null);
      if (solarFileInputRef.current) {
        solarFileInputRef.current.value = '';
      }
      setSolarIdemKey(newIdempotencyKey('fit'));
      await loadAccountData();
    } catch {
      setSolarError('Network error while uploading solar export reading.');
    }
  }

  const maxBucketKwh = usage ? Math.max(...usage.buckets.map((b) => b.kwh), 1) : 1;

  return (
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
            <span className="metric-value" data-testid="tariff-rates">
              {account
                ? `${account.unitRatePence}p/kWh · ${account.offPeakRatePence}p off-peak · ${account.standingChargePencePerDay}p/day`
                : '—'}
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
              <label htmlFor="reading-rollover">Verified meter rollover (5- or 6-digit dial)</label>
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
          {usageError && (
            <div className="alert" role="alert">
              {usageError}
            </div>
          )}
          <div className="tab-row" role="group" aria-label="Usage granularity">
            {(['day', 'week', 'month'] as const).map((g) => (
              <button
                key={g}
                type="button"
                className="tab-btn"
                aria-pressed={usageGranularity === g}
                onClick={() => setUsageGranularity(g)}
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
          <form onSubmit={handleUpdateDirectDebit} noValidate>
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

      <QuoteSection
        session={session}
        onTariffSwitched={(updated) => {
          setAccount(updated);
          void loadUsage(usageGranularity);
        }}
      />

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
                ref={solarFileInputRef}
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
        {statementsLoadError && (
          <div className="alert" role="alert">
            {statementsLoadError}
          </div>
        )}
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
        {readingsLoadError && (
          <div className="alert" role="alert">
            {readingsLoadError}
          </div>
        )}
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
  );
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
      const parsed = await parseJsonSafe<Session>(res);
      if (!parsed.ok) {
        setLoginError('Received malformed authentication response. Please try again.');
        return;
      }
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(parsed.data));
      setSession(parsed.data);
    } catch {
      setLoginError('Unable to reach the authentication service. Please try again.');
    }
  }

  async function handleSignOut() {
    const activeSession = session;
    window.localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setLoginError(null);

    if (activeSession) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${activeSession.token}` },
        });
      } catch {
        // Local session already cleared even if network logout fails
      }
    }
  }

  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <h1 className="brand-title">UK Renewable Energy Portal</h1>
          {session && (
            <button type="button" className="btn btn-secondary" onClick={() => void handleSignOut()}>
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
              <p className="demo-note">
                Synthetic demo accounts: <strong>alice.green@example.uk</strong> (smart meter) or{' '}
                <strong>bob.wind@example.uk</strong> (standard meter). See README for local passwords.
              </p>
            </section>
            <QuoteSection key="public" session={null} />
          </>
        ) : (
          <AuthenticatedDashboard key={session.accountId} session={session} />
        )}
      </main>
    </>
  );
}
