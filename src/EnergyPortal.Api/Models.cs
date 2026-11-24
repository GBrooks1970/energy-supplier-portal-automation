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
