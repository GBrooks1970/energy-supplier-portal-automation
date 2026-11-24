using System.Collections.Concurrent;
using System.Globalization;

namespace EnergyPortal.Api;

public sealed class EnergyAccountState
{
    public required string AccountId { get; init; }
    public required string Email { get; init; }
    public required string Password { get; init; }
    public required string CustomerName { get; init; }
    public required string TariffName { get; init; }
    public required int UnitRatePence { get; init; }
    public required int StandingChargePencePerDay { get; init; }
    public int BalancePence { get; set; }
    public List<MeterReading> Readings { get; } = [];
    public List<Statement> Statements { get; } = [];
    public List<PaymentReceipt> Payments { get; } = [];
}

public sealed record DomainError(int StatusCode, string Title, string Detail, string ErrorCode);

public sealed class EnergyStore
{
    private readonly object _lock = new();
    private readonly Dictionary<string, EnergyAccountState> _accounts = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<string, string> _tokens = new(StringComparer.Ordinal);
    private readonly Dictionary<string, MeterReading> _readingIdempotency = new(StringComparer.Ordinal);
    private readonly Dictionary<string, PaymentReceipt> _paymentIdempotency = new(StringComparer.Ordinal);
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
                BalancePence = 4500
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
                TariffName = "Smart EV Renewable",
                UnitRatePence = 22,
                StandingChargePencePerDay = 58,
                BalancePence = 1200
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
}
