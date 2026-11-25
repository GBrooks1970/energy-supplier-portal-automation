namespace EnergyPortal.Api;

public sealed record LoginRequest(string Email, string Password);

public sealed record LoginResponse(string Token, string AccountId, string CustomerName);

public sealed record AccountSummary(
    string AccountId,
    string CustomerName,
    string TariffName,
    int UnitRatePence,
    int StandingChargePencePerDay,
    int BalancePence);

public sealed record SubmitReadingRequest(
    string Fuel,
    int ValueKwh,
    string ReadingDate,
    bool IsRollover = false);

public sealed record MeterReading(
    string ReadingId,
    string AccountId,
    string Fuel,
    int ValueKwh,
    string ReadingDate,
    DateTimeOffset SubmittedAtUtc);

public sealed record ReadingListResponse(string AccountId, IReadOnlyList<MeterReading> Readings);

public sealed record Statement(
    string StatementId,
    string AccountId,
    int ConsumptionKwh,
    int EnergyChargePence,
    int StandingChargePence,
    int VatPence,
    int TotalPence,
    DateTimeOffset IssuedAtUtc);

public sealed record StatementListResponse(
    string AccountId,
    int BalancePence,
    IReadOnlyList<Statement> Statements);

public sealed record SubmitPaymentRequest(int AmountPence, string PaymentToken);

public sealed record PaymentReceipt(
    string PaymentId,
    string AccountId,
    int AmountPence,
    int NewBalancePence,
    DateTimeOffset ProcessedAtUtc);

public sealed record QuoteRequest(
    string Postcode,
    string MeterType,
    int AnnualElectricityKwh,
    bool HasEv = false,
    bool HasHeatPump = false);

public sealed record TariffQuote(
    string TariffCode,
    string TariffName,
    int UnitRatePence,
    int OffPeakRatePence,
    int StandingChargePencePerDay,
    int EstimatedAnnualPence,
    int EstimatedMonthlyPence,
    bool RequiresSmartMeter,
    bool Eligible,
    string? IneligibilityReason);

public sealed record QuoteResponse(
    string Postcode,
    string Region,
    string MeterType,
    int AnnualElectricityKwh,
    IReadOnlyList<TariffQuote> Quotes);

public sealed record TariffSwitchRequest(string TariffCode);

public sealed record UsageBucket(string PeriodLabel, int Kwh, int CostPence);

public sealed record UsageAnalyticsResponse(
    string AccountId,
    string Granularity,
    int TotalKwh,
    int TotalCostPence,
    IReadOnlyList<UsageBucket> Buckets);

public sealed record DirectDebitArrangement(
    string AccountId,
    int MonthlyAmountPence,
    int CollectionDay,
    int RecommendedAmountPence,
    DateTimeOffset UpdatedAtUtc);

public sealed record UpdateDirectDebitRequest(int MonthlyAmountPence, int CollectionDay);

public sealed record SolarExportSubmission(
    string SubmissionId,
    string AccountId,
    string Quarter,
    int GenerationKwh,
    int ExportKwh,
    int GenerationDeltaKwh,
    int ExportDeltaKwh,
    int GenerationPaymentPence,
    int ExportPaymentPence,
    int TotalCreditPence,
    int NewBalancePence,
    string PhotoFileName,
    string PhotoContentType,
    long PhotoSizeBytes,
    string PhotoSha256,
    DateTimeOffset SubmittedAtUtc);

public sealed record SolarExportSummary(
    string AccountId,
    string FitReference,
    int GenerationRatePencePerKwh,
    int ExportRatePencePerKwh,
    int TotalExportCreditPence,
    int LastGenerationKwh,
    int LastExportKwh,
    IReadOnlyList<SolarExportSubmission> Submissions);
