using System.Collections.Concurrent;
using System.Globalization;

namespace EnergyPortal.Api;

public sealed class EnergyAccountState
{
    public required string AccountId { get; init; }
    public required string Email { get; init; }
    public required string Password { get; init; }
    public required string CustomerName { get; init; }
    public required string TariffName { get; set; }
    public required int UnitRatePence { get; set; }
    public required int StandingChargePencePerDay { get; set; }
    public required bool HasSmartMeter { get; init; }
    public int BalancePence { get; set; }
    public int DirectDebitAmountPence { get; set; }
    public int DirectDebitCollectionDay { get; set; }
    public int DirectDebitRecommendedPence { get; init; }
    public DateTimeOffset DirectDebitUpdatedAtUtc { get; set; }
    public required string FitReference { get; init; }
    public required int GenerationRatePencePerKwh { get; init; }
    public required int ExportRatePencePerKwh { get; init; }
    public int LastGenerationKwh { get; set; }
    public int LastExportKwh { get; set; }
    public List<MeterReading> Readings { get; } = [];
    public List<Statement> Statements { get; } = [];
    public List<PaymentReceipt> Payments { get; } = [];
    public List<SolarExportSubmission> SolarSubmissions { get; } = [];
}

public sealed record DomainError(int StatusCode, string Title, string Detail, string ErrorCode);

public sealed class EnergyStore
{
    private readonly object _lock = new();
    private readonly Dictionary<string, EnergyAccountState> _accounts = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<string, string> _tokens = new(StringComparer.Ordinal);
    private readonly Dictionary<string, MeterReading> _readingIdempotency = new(StringComparer.Ordinal);
    private readonly Dictionary<string, PaymentReceipt> _paymentIdempotency = new(StringComparer.Ordinal);
    private readonly Dictionary<string, SolarExportSubmission> _solarIdempotency = new(StringComparer.Ordinal);
    private int _sequence = 100;

    public EnergyStore()
    {
        Reset();
    }

    public void Reset()
    {
        lock (_lock)
        {
            _accounts.Clear();
            _tokens.Clear();
            _readingIdempotency.Clear();
            _paymentIdempotency.Clear();
            _solarIdempotency.Clear();
            _sequence = 100;

            var alice = new EnergyAccountState
            {
                AccountId = "GE-100001",
                Email = "alice.green@example.uk",
                Password = "GreenEnergy!2026",
                CustomerName = "Alice Green",
                TariffName = "100% Renewable Fixed 12M",
                UnitRatePence = 24,
                StandingChargePencePerDay = 60,
                HasSmartMeter = true,
                BalancePence = 4500,
                DirectDebitAmountPence = 8500,
                DirectDebitCollectionDay = 1,
                DirectDebitRecommendedPence = 9000,
                DirectDebitUpdatedAtUtc = new DateTimeOffset(2026, 10, 1, 8, 0, 0, TimeSpan.Zero),
                FitReference = "FIT-UK-900101",
                GenerationRatePencePerKwh = 7,
                ExportRatePencePerKwh = 15,
                LastGenerationKwh = 4200,
                LastExportKwh = 1900
            };
            alice.Readings.Add(new MeterReading(
                "RD-001",
                alice.AccountId,
                "electricity",
                12000,
                "2026-10-25",
                new DateTimeOffset(2026, 10, 25, 9, 0, 0, TimeSpan.Zero)));
            alice.Readings.Add(new MeterReading(
                "RD-002",
                alice.AccountId,
                "gas",
                8400,
                "2026-10-25",
                new DateTimeOffset(2026, 10, 25, 9, 5, 0, TimeSpan.Zero)));
            alice.Statements.Add(new Statement(
                "ST-001",
                alice.AccountId,
                150,
                3600,
                686,
                214,
                4500,
                new DateTimeOffset(2026, 10, 25, 9, 10, 0, TimeSpan.Zero)));

            var bob = new EnergyAccountState
            {
                AccountId = "GE-100002",
                Email = "bob.wind@example.uk",
                Password = "WindPower!2026",
                CustomerName = "Bob Wind",
                TariffName = "100% Renewable Fixed 12M",
                UnitRatePence = 24,
                StandingChargePencePerDay = 60,
                HasSmartMeter = false,
                BalancePence = 1200,
                DirectDebitAmountPence = 6500,
                DirectDebitCollectionDay = 15,
                DirectDebitRecommendedPence = 6800,
                DirectDebitUpdatedAtUtc = new DateTimeOffset(2026, 10, 15, 8, 0, 0, TimeSpan.Zero),
                FitReference = "FIT-UK-900102",
                GenerationRatePencePerKwh = 7,
                ExportRatePencePerKwh = 15,
                LastGenerationKwh = 1000,
                LastExportKwh = 400
            };
            bob.Readings.Add(new MeterReading(
                "RD-003",
                bob.AccountId,
                "electricity",
                5100,
                "2026-10-25",
                new DateTimeOffset(2026, 10, 25, 10, 0, 0, TimeSpan.Zero)));

            _accounts[alice.AccountId] = alice;
            _accounts[bob.AccountId] = bob;
        }
    }

    public LoginResponse? Authenticate(LoginRequest request)
    {
        lock (_lock)
        {
            var account = _accounts.Values.FirstOrDefault(a =>
                string.Equals(a.Email, request.Email?.Trim(), StringComparison.OrdinalIgnoreCase) &&
                string.Equals(a.Password, request.Password, StringComparison.Ordinal));

            if (account is null)
            {
                return null;
            }

            var token = $"ge-tok-{account.AccountId}-{Guid.NewGuid():N}";
            _tokens[token] = account.AccountId;
            return new LoginResponse(token, account.AccountId, account.CustomerName);
        }
    }

    public string? ResolveAccountIdFromToken(string? authorizationHeader)
    {
        if (string.IsNullOrWhiteSpace(authorizationHeader) ||
            !authorizationHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        var token = authorizationHeader["Bearer ".Length..].Trim();
        return _tokens.TryGetValue(token, out var accountId) ? accountId : null;
    }

    public AccountSummary? GetAccountSummary(string accountId)
    {
        lock (_lock)
        {
            if (!_accounts.TryGetValue(accountId, out var a))
            {
                return null;
            }

            return new AccountSummary(
                a.AccountId,
                a.CustomerName,
                a.TariffName,
                a.UnitRatePence,
                a.StandingChargePencePerDay,
                a.BalancePence);
        }
    }

    public ReadingListResponse? GetReadings(string accountId)
    {
        lock (_lock)
        {
            if (!_accounts.TryGetValue(accountId, out var a))
            {
                return null;
            }

            return new ReadingListResponse(a.AccountId, a.Readings.ToList());
        }
    }

    public StatementListResponse? GetStatements(string accountId)
    {
        lock (_lock)
        {
            if (!_accounts.TryGetValue(accountId, out var a))
            {
                return null;
            }

            return new StatementListResponse(a.AccountId, a.BalancePence, a.Statements.ToList());
        }
    }

    public (MeterReading? Reading, DomainError? Error) SubmitReading(
        string accountId,
        SubmitReadingRequest request,
        string? idempotencyKey)
    {
        lock (_lock)
        {
            if (!_accounts.TryGetValue(accountId, out var account))
            {
                return (null, new DomainError(404, "Account not found", $"Account '{accountId}' does not exist.", "ACCOUNT_NOT_FOUND"));
            }

            if (!string.IsNullOrWhiteSpace(idempotencyKey))
            {
                var compositeKey = $"{accountId}:reading:{idempotencyKey.Trim()}";
                if (_readingIdempotency.TryGetValue(compositeKey, out var existing))
                {
                    return (existing, null);
                }
            }

            var fuel = request.Fuel?.Trim().ToLowerInvariant();
            if (fuel is not ("electricity" or "gas"))
            {
                return (null, new DomainError(422, "Invalid fuel type", "Fuel must be 'electricity' or 'gas'.", "INVALID_READING_FORMAT"));
            }

            if (request.ValueKwh < 0 || request.ValueKwh > 999_999)
            {
                return (null, new DomainError(422, "Invalid meter reading value", "Meter reading must be between 0 and 999999 kWh.", "INVALID_READING_FORMAT"));
            }

            if (!DateOnly.TryParseExact(request.ReadingDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsedDate))
            {
                return (null, new DomainError(422, "Invalid reading date", "Reading date must use YYYY-MM-DD format.", "INVALID_READING_FORMAT"));
            }

            var todayUtc = DateOnly.FromDateTime(DateTime.UtcNow);
            if (parsedDate > todayUtc)
            {
                return (null, new DomainError(422, "Future reading date not allowed", $"Reading date {parsedDate:yyyy-MM-dd} cannot be in the future.", "FUTURE_DATE_NOT_ALLOWED"));
            }

            var previous = account.Readings
                .Where(r => string.Equals(r.Fuel, fuel, StringComparison.Ordinal))
                .LastOrDefault();

            var consumptionKwh = 0;
            var periodDays = 30;

            if (previous is not null)
            {
                if (request.ValueKwh < previous.ValueKwh && !request.IsRollover)
                {
                    return (null, new DomainError(
                        422,
                        "Reading lower than previous",
                        $"Submitted {fuel} reading ({request.ValueKwh} kWh) is lower than previous reading ({previous.ValueKwh} kWh).",
                        "READING_TOO_LOW"));
                }

                consumptionKwh = BillingCalculator.CalculateConsumptionKwh(previous.ValueKwh, request.ValueKwh, request.IsRollover);

                if (DateOnly.TryParseExact(previous.ReadingDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var prevDate))
                {
                    periodDays = Math.Max(1, parsedDate.DayNumber - prevDate.DayNumber);
                }
            }

            var now = DateTimeOffset.UtcNow;
            var seq = ++_sequence;
            var reading = new MeterReading(
                $"RD-{seq}",
                account.AccountId,
                fuel,
                request.ValueKwh,
                parsedDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                now);

            var charges = BillingCalculator.CalculateCharges(
                consumptionKwh,
                account.UnitRatePence,
                account.StandingChargePencePerDay,
                periodDays);

            var statement = new Statement(
                $"ST-{seq}",
                account.AccountId,
                charges.ConsumptionKwh,
                charges.EnergyChargePence,
                charges.StandingChargePence,
                charges.VatPence,
                charges.TotalPence,
                now);

            account.Readings.Add(reading);
            account.Statements.Add(statement);
            account.BalancePence += charges.TotalPence;

            if (!string.IsNullOrWhiteSpace(idempotencyKey))
            {
                _readingIdempotency[$"{accountId}:reading:{idempotencyKey.Trim()}"] = reading;
            }

            return (reading, null);
        }
    }

    public (PaymentReceipt? Receipt, DomainError? Error) SubmitPayment(
        string accountId,
        SubmitPaymentRequest request,
        string? idempotencyKey)
    {
        lock (_lock)
        {
            if (!_accounts.TryGetValue(accountId, out var account))
            {
                return (null, new DomainError(404, "Account not found", $"Account '{accountId}' does not exist.", "ACCOUNT_NOT_FOUND"));
            }

            if (!string.IsNullOrWhiteSpace(idempotencyKey))
            {
                var compositeKey = $"{accountId}:payment:{idempotencyKey.Trim()}";
                if (_paymentIdempotency.TryGetValue(compositeKey, out var existing))
                {
                    return (existing, null);
                }
            }

            if (request.AmountPence < 100 || request.AmountPence > 500_000)
            {
                return (null, new DomainError(422, "Invalid payment amount", "Payment amount must be between £1.00 (100p) and £5,000.00 (500000p).", "INVALID_PAYMENT_AMOUNT"));
            }

            if (string.IsNullOrWhiteSpace(request.PaymentToken) || request.PaymentToken.Trim().Length < 4)
            {
                return (null, new DomainError(422, "Invalid payment token", "A valid payment token is required.", "INVALID_PAYMENT_TOKEN"));
            }

            var seq = ++_sequence;
            account.BalancePence -= request.AmountPence;

            var receipt = new PaymentReceipt(
                $"PAY-{seq}",
                account.AccountId,
                request.AmountPence,
                account.BalancePence,
                DateTimeOffset.UtcNow);

            account.Payments.Add(receipt);

            if (!string.IsNullOrWhiteSpace(idempotencyKey))
            {
                _paymentIdempotency[$"{accountId}:payment:{idempotencyKey.Trim()}"] = receipt;
            }

            return (receipt, null);
        }
    }

    public (AccountSummary? Account, DomainError? Error) SwitchTariff(string accountId, TariffSwitchRequest request)
    {
        lock (_lock)
        {
            if (!_accounts.TryGetValue(accountId, out var account))
            {
                return (null, new DomainError(404, "Account not found", $"Account '{accountId}' does not exist.", "ACCOUNT_NOT_FOUND"));
            }

            var tariff = QuoteCalculator.LookupTariff(request.TariffCode);
            if (tariff is null)
            {
                return (null, new DomainError(422, "Unknown tariff code", $"Tariff '{request.TariffCode}' is not available.", "INVALID_TARIFF_CODE"));
            }

            if (tariff.Value.RequiresSmartMeter && !account.HasSmartMeter)
            {
                return (null, new DomainError(
                    422,
                    "Smart meter required",
                    $"Tariff '{tariff.Value.Name}' requires an active smart meter.",
                    "SMART_METER_REQUIRED"));
            }

            account.TariffName = tariff.Value.Name;
            account.UnitRatePence = tariff.Value.UnitRatePence;
            account.StandingChargePencePerDay = tariff.Value.StandingChargePencePerDay;

            return (new AccountSummary(
                account.AccountId,
                account.CustomerName,
                account.TariffName,
                account.UnitRatePence,
                account.StandingChargePencePerDay,
                account.BalancePence), null);
        }
    }

    public (UsageAnalyticsResponse? Usage, DomainError? Error) GetUsageAnalytics(string accountId, string granularity)
    {
        lock (_lock)
        {
            if (!_accounts.TryGetValue(accountId, out var account))
            {
                return (null, new DomainError(404, "Account not found", $"Account '{accountId}' does not exist.", "ACCOUNT_NOT_FOUND"));
            }

            var mode = string.IsNullOrWhiteSpace(granularity) ? "day" : granularity.Trim().ToLowerInvariant();
            (string Label, int Kwh)[] rawBuckets = mode switch
            {
                "day" =>
                [
                    ("00:00-04:00", 2),
                    ("04:00-08:00", 3),
                    ("08:00-12:00", 4),
                    ("12:00-16:00", 3),
                    ("16:00-20:00", 6),
                    ("20:00-24:00", 2)
                ],
                "week" =>
                [
                    ("Mon", 18),
                    ("Tue", 21),
                    ("Wed", 19),
                    ("Thu", 22),
                    ("Fri", 20),
                    ("Sat", 25),
                    ("Sun", 24)
                ],
                "month" =>
                [
                    ("Week 1", 142),
                    ("Week 2", 155),
                    ("Week 3", 148),
                    ("Week 4", 160)
                ],
                _ => []
            };

            if (rawBuckets.Length == 0)
            {
                return (null, new DomainError(
                    422,
                    "Invalid usage granularity",
                    "Granularity must be 'day', 'week', or 'month'.",
                    "INVALID_GRANULARITY"));
            }

            var buckets = rawBuckets
                .Select(b => new UsageBucket(b.Label, b.Kwh, b.Kwh * account.UnitRatePence))
                .ToList();

            var totalKwh = buckets.Sum(b => b.Kwh);
            var totalCostPence = buckets.Sum(b => b.CostPence);
            return (new UsageAnalyticsResponse(account.AccountId, mode, totalKwh, totalCostPence, buckets), null);
        }
    }

    public DirectDebitArrangement? GetDirectDebit(string accountId)
    {
        lock (_lock)
        {
            if (!_accounts.TryGetValue(accountId, out var account))
            {
                return null;
            }

            return new DirectDebitArrangement(
                account.AccountId,
                account.DirectDebitAmountPence,
                account.DirectDebitCollectionDay,
                account.DirectDebitRecommendedPence,
                account.DirectDebitUpdatedAtUtc);
        }
    }

    public (DirectDebitArrangement? Arrangement, DomainError? Error) UpdateDirectDebit(
        string accountId,
        UpdateDirectDebitRequest request)
    {
        lock (_lock)
        {
            if (!_accounts.TryGetValue(accountId, out var account))
            {
                return (null, new DomainError(404, "Account not found", $"Account '{accountId}' does not exist.", "ACCOUNT_NOT_FOUND"));
            }

            if (request.MonthlyAmountPence < 1000 || request.MonthlyAmountPence > 100_000)
            {
                return (null, new DomainError(
                    422,
                    "Invalid Direct Debit amount",
                    "Monthly Direct Debit must be between £10.00 (1000p) and £1,000.00 (100000p).",
                    "INVALID_DIRECT_DEBIT_AMOUNT"));
            }

            if (request.CollectionDay < 1 || request.CollectionDay > 28)
            {
                return (null, new DomainError(
                    422,
                    "Invalid collection day",
                    "Direct Debit collection day must be between 1 and 28.",
                    "INVALID_COLLECTION_DAY"));
            }

            account.DirectDebitAmountPence = request.MonthlyAmountPence;
            account.DirectDebitCollectionDay = request.CollectionDay;
            account.DirectDebitUpdatedAtUtc = DateTimeOffset.UtcNow;

            return (new DirectDebitArrangement(
                account.AccountId,
                account.DirectDebitAmountPence,
                account.DirectDebitCollectionDay,
                account.DirectDebitRecommendedPence,
                account.DirectDebitUpdatedAtUtc), null);
        }
    }

    public SolarExportSummary? GetSolarExportSummary(string accountId)
    {
        lock (_lock)
        {
            if (!_accounts.TryGetValue(accountId, out var account))
            {
                return null;
            }

            return new SolarExportSummary(
                account.AccountId,
                account.FitReference,
                account.GenerationRatePencePerKwh,
                account.ExportRatePencePerKwh,
                account.SolarSubmissions.Sum(s => s.TotalCreditPence),
                account.LastGenerationKwh,
                account.LastExportKwh,
                account.SolarSubmissions.ToList());
        }
    }

    public (SolarExportSubmission? Submission, DomainError? Error) SubmitSolarExport(
        string accountId,
        string quarter,
        int generationKwh,
        int exportKwh,
        ValidatedPhoto photo,
        string? idempotencyKey)
    {
        lock (_lock)
        {
            if (!_accounts.TryGetValue(accountId, out var account))
            {
                return (null, new DomainError(404, "Account not found", $"Account '{accountId}' does not exist.", "ACCOUNT_NOT_FOUND"));
            }

            if (!string.IsNullOrWhiteSpace(idempotencyKey))
            {
                var compositeKey = $"{accountId}:solar:{idempotencyKey.Trim()}";
                if (_solarIdempotency.TryGetValue(compositeKey, out var existing))
                {
                    return (existing, null);
                }
            }

            var cleanQuarter = quarter?.Trim() ?? string.Empty;
            if (!System.Text.RegularExpressions.Regex.IsMatch(cleanQuarter, @"^\d{4}-Q[1-4]$"))
            {
                return (null, new DomainError(
                    422,
                    "Invalid quarter format",
                    "Quarter must match YYYY-Q1..Q4 (e.g. 2026-Q4).",
                    "INVALID_QUARTER"));
            }

            if (generationKwh < account.LastGenerationKwh || exportKwh < account.LastExportKwh)
            {
                return (null, new DomainError(
                    422,
                    "Solar reading lower than previous",
                    $"Submitted readings (generation {generationKwh}, export {exportKwh}) cannot be lower than previous ({account.LastGenerationKwh}, {account.LastExportKwh}).",
                    "READING_TOO_LOW"));
            }

            var generationDelta = generationKwh - account.LastGenerationKwh;
            var exportDelta = exportKwh - account.LastExportKwh;
            if (exportDelta > generationDelta)
            {
                return (null, new DomainError(
                    422,
                    "Export exceeds generation",
                    $"Exported solar energy ({exportDelta} kWh) cannot exceed generated solar energy ({generationDelta} kWh).",
                    "EXPORT_EXCEEDS_GENERATION"));
            }

            var generationPaymentPence = generationDelta * account.GenerationRatePencePerKwh;
            var exportPaymentPence = exportDelta * account.ExportRatePencePerKwh;
            var totalCreditPence = generationPaymentPence + exportPaymentPence;

            account.LastGenerationKwh = generationKwh;
            account.LastExportKwh = exportKwh;
            account.BalancePence -= totalCreditPence;

            var seq = ++_sequence;
            var submission = new SolarExportSubmission(
                $"FIT-{seq}",
                account.AccountId,
                cleanQuarter,
                generationKwh,
                exportKwh,
                generationDelta,
                exportDelta,
                generationPaymentPence,
                exportPaymentPence,
                totalCreditPence,
                account.BalancePence,
                photo.FileName,
                photo.ContentType,
                photo.SizeBytes,
                photo.Sha256Hex,
                DateTimeOffset.UtcNow);

            account.SolarSubmissions.Add(submission);

            if (!string.IsNullOrWhiteSpace(idempotencyKey))
            {
                _solarIdempotency[$"{accountId}:solar:{idempotencyKey.Trim()}"] = submission;
            }

            return (submission, null);
        }
    }
}
