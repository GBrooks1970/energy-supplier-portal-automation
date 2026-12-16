export interface Session {
  token: string;
  accountId: string;
  customerName: string;
}

export interface AccountSummary {
  accountId: string;
  customerName: string;
  tariffName: string;
  unitRatePence: number;
  offPeakRatePence: number;
  standingChargePencePerDay: number;
  balancePence: number;
}

export interface MeterReading {
  readingId: string;
  accountId: string;
  fuel: 'electricity' | 'gas';
  valueKwh: number;
  readingDate: string;
  submittedAtUtc: string;
}

export interface Statement {
  statementId: string;
  accountId: string;
  consumptionKwh: number;
  energyChargePence: number;
  standingChargePence: number;
  vatPence: number;
  totalPence: number;
  issuedAtUtc: string;
}

export interface TariffQuote {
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

export interface QuoteResponse {
  postcode: string;
  region: string;
  meterType: string;
  annualElectricityKwh: number;
  quotes: TariffQuote[];
}

export interface UsageBucket {
  periodLabel: string;
  kwh: number;
  costPence: number;
}

export interface UsageAnalytics {
  accountId: string;
  granularity: 'day' | 'week' | 'month';
  totalKwh: number;
  totalCostPence: number;
  buckets: UsageBucket[];
}

export interface DirectDebitArrangement {
  accountId: string;
  monthlyAmountPence: number;
  collectionDay: number;
  recommendedAmountPence: number;
  updatedAtUtc: string;
}

export interface SolarExportSubmission {
  submissionId: string;
  accountId: string;
  quarter: string;
  generationKwh: number;
  exportKwh: number;
  generationDeltaKwh: number;
  exportDeltaKwh: number;
  generationPaymentPence: number;
  exportPaymentPence: number;
  totalCreditPence: number;
  newBalancePence: number;
  photoFileName: string;
  photoContentType: string;
  photoSizeBytes: number;
  photoSha256: string;
  submittedAtUtc: string;
}

export interface SolarExportSummary {
  accountId: string;
  fitReference: string;
  generationRatePencePerKwh: number;
  exportRatePencePerKwh: number;
  totalExportCreditPence: number;
  lastGenerationKwh: number;
  lastExportKwh: number;
  submissions: SolarExportSubmission[];
}

export interface ProblemPayload {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  errorCode?: string;
  target?: string;
}

export type SafeJsonResult<T> = { ok: true; data: T } | { ok: false; malformed: true };

export const SESSION_KEY = 'energy_portal_session';

export function formatGbp(pence: number): string {
  const negative = pence < 0;
  const abs = Math.abs(pence);
  const pounds = (abs / 100).toFixed(2);
  return negative ? `-£${pounds}` : `£${pounds}`;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function newIdempotencyKey(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function parseJsonSafe<T>(res: Response): Promise<SafeJsonResult<T>> {
  try {
    const text = await res.text();
    if (!text.trim()) {
      return { ok: false, malformed: true };
    }
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    return { ok: false, malformed: true };
  }
}
