using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace EnergyPortal.Api.Tests;

public sealed class DomainAndResilienceTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public DomainAndResilienceTests(WebApplicationFactory<Program> factory)
    {
        _factory = TestFactoryHelper.WithTestingClock(factory);
    }

    private async Task<(HttpClient Client, string AccountId)> LoginAsAliceAsync()
    {
        var client = _factory.CreateClient();
        await client.PostAsync("/api/test/reset", null);
        var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest("alice.green@example.uk", "GreenEnergy!2026"));
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var payload = await login.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.NotNull(payload);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", payload.Token);
        return (client, payload.AccountId);
    }

    [Fact]
    public void BillingCalculator_ComputesIntegerPenceAndFivePercentVatDeterministically()
    {
        var charges = BillingCalculator.CalculateCharges(
            consumptionKwh: 100,
            unitRatePence: 24,
            standingChargePencePerDay: 60,
            periodDays: 30);

        Assert.Equal(2400, charges.EnergyChargePence);
        Assert.Equal(1800, charges.StandingChargePence);
        Assert.Equal(210, charges.VatPence); // 5% of 4200
        Assert.Equal(4410, charges.TotalPence);
    }

    [Theory]
    [InlineData(19, 0, 19)]
    [InlineData(20, 1, 21)]
    [InlineData(39, 1, 40)]
    [InlineData(40, 2, 42)]
    public void BillingCalculator_TruncatesUkFivePercentVatToWholePence(int subtotalPence, int expectedVat, int expectedTotal)
    {
        var charges = BillingCalculator.CalculateCharges(
            consumptionKwh: subtotalPence,
            unitRatePence: 1,
            standingChargePencePerDay: 0,
            periodDays: 0);

        Assert.Equal(expectedVat, charges.VatPence);
        Assert.Equal(expectedTotal, charges.TotalPence);
    }

    [Fact]
    public void BillingCalculator_CheckedArithmeticThrowsOnOverflow()
    {
        Assert.Throws<OverflowException>(() =>
            BillingCalculator.CalculateCharges(
                consumptionKwh: int.MaxValue,
                unitRatePence: 2,
                standingChargePencePerDay: 0,
                periodDays: 0));
    }

    [Fact]
    public void BillingCalculator_HandlesFiveDigitMeterRollover()
    {
        var consumption = BillingCalculator.CalculateConsumptionKwh(99_950, 50, isRollover: true);
        Assert.Equal(100, consumption);
    }

    [Fact]
    public void BillingCalculator_HandlesSixDigitMeterRolloverAndRejectsInvalidCalls()
    {
        Assert.Equal(100, BillingCalculator.CalculateConsumptionKwh(999_950, 50, isRollover: true));
        Assert.Equal(880_050, BillingCalculator.CalculateConsumptionKwh(120_000, 50, isRollover: true));
        Assert.Throws<InvalidOperationException>(() =>
            BillingCalculator.CalculateConsumptionKwh(120_000, 50, isRollover: false));
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            BillingCalculator.CalculateConsumptionKwh(1_000_000, 50, isRollover: true));
    }

    [Fact]
    public async Task SubmitReading_SixDigitRolloverViaHttpSucceedsWithout500()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        var step1 = await client.PostAsJsonAsync(
            $"/api/accounts/{accountId}/readings",
            new SubmitReadingRequest("electricity", 120_000, "2026-11-10"));
        Assert.Equal(HttpStatusCode.Created, step1.StatusCode);

        var rolloverRes = await client.PostAsJsonAsync(
            $"/api/accounts/{accountId}/readings",
            new SubmitReadingRequest("electricity", 50, TestFactoryHelper.TestReadingDate, IsRollover: true));
        Assert.Equal(HttpStatusCode.Created, rolloverRes.StatusCode);

        var statements = await client.GetFromJsonAsync<StatementListResponse>($"/api/accounts/{accountId}/statements");
        Assert.NotNull(statements);
        Assert.Equal(880_050, statements.Statements[^1].ConsumptionKwh);

        // Also confirm 999,950 -> 50 = 100 kWh on 6-digit dial
        var stepHigh = await client.PostAsJsonAsync(
            $"/api/accounts/{accountId}/readings",
            new SubmitReadingRequest("electricity", 999_950, TestFactoryHelper.TestReadingDate));
        Assert.Equal(HttpStatusCode.Created, stepHigh.StatusCode);

        var rolloverHigh = await client.PostAsJsonAsync(
            $"/api/accounts/{accountId}/readings",
            new SubmitReadingRequest("electricity", 50, TestFactoryHelper.TestReadingDate, IsRollover: true));
        Assert.Equal(HttpStatusCode.Created, rolloverHigh.StatusCode);

        var statementsAfter = await client.GetFromJsonAsync<StatementListResponse>($"/api/accounts/{accountId}/statements");
        Assert.Equal(100, statementsAfter!.Statements[^1].ConsumptionKwh);
    }

    [Fact]
    public async Task SubmitReading_RejectsLowerThanPreviousBackdatedAndEnforcesAccountIsolation()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        var lowResponse = await client.PostAsJsonAsync($"/api/accounts/{accountId}/readings", new SubmitReadingRequest(
            "electricity", 11900, TestFactoryHelper.TestReadingDate));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, lowResponse.StatusCode);
        Assert.Equal("application/problem+json", lowResponse.Content.Headers.ContentType?.MediaType);
        using (var doc = JsonDocument.Parse(await lowResponse.Content.ReadAsStringAsync()))
        {
            Assert.Equal("READING_TOO_LOW", doc.RootElement.GetProperty("errorCode").GetString());
        }

        var backdatedResponse = await client.PostAsJsonAsync($"/api/accounts/{accountId}/readings", new SubmitReadingRequest(
            "electricity", 12100, "2026-10-20"));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, backdatedResponse.StatusCode);
        Assert.Equal("application/problem+json", backdatedResponse.Content.Headers.ContentType?.MediaType);
        using (var doc = JsonDocument.Parse(await backdatedResponse.Content.ReadAsStringAsync()))
        {
            Assert.Equal("READING_DATE_BEFORE_PREVIOUS", doc.RootElement.GetProperty("errorCode").GetString());
        }

        var forbiddenResponse = await client.GetAsync("/api/accounts/GE-100002");
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenResponse.StatusCode);
    }

    [Fact]
    public async Task SubmitReading_GasReadingUpdatesLedgerCorrectly()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        // Seeded Alice gas reading RD-002 is 8400 kWh on 2026-10-25
        var res = await client.PostAsJsonAsync($"/api/accounts/{accountId}/readings", new SubmitReadingRequest(
            "gas", 8500, TestFactoryHelper.TestReadingDate));
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var created = await res.Content.ReadFromJsonAsync<MeterReading>();
        Assert.NotNull(created);
        Assert.Equal("gas", created.Fuel);
        Assert.Equal(8500, created.ValueKwh);

        var statements = await client.GetFromJsonAsync<StatementListResponse>($"/api/accounts/{accountId}/statements");
        Assert.Equal(8910, statements!.BalancePence);
        Assert.Equal(100, statements.Statements[^1].ConsumptionKwh);
    }

    [Fact]
    public async Task SubmitReading_ReconcilesBillingHonoursIdempotencyAndRejectsPayloadConflict()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        using var req1 = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/readings")
        {
            Content = JsonContent.Create(new SubmitReadingRequest("electricity", 12100, TestFactoryHelper.TestReadingDate))
        };
        req1.Headers.Add("Idempotency-Key", "idem-reading-001");
        var res1 = await client.SendAsync(req1);
        Assert.Equal(HttpStatusCode.Created, res1.StatusCode);
        var reading1 = await res1.Content.ReadFromJsonAsync<MeterReading>();

        // Duplicate with same Idempotency-Key and identical payload returns same reading without double-billing
        using var req2 = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/readings")
        {
            Content = JsonContent.Create(new SubmitReadingRequest("electricity", 12100, TestFactoryHelper.TestReadingDate))
        };
        req2.Headers.Add("Idempotency-Key", "idem-reading-001");
        var res2 = await client.SendAsync(req2);
        Assert.Equal(HttpStatusCode.Created, res2.StatusCode);
        var reading2 = await res2.Content.ReadFromJsonAsync<MeterReading>();
        Assert.Equal(reading1!.ReadingId, reading2!.ReadingId);

        // Same Idempotency-Key with different payload MUST return 409 Conflict
        using var conflictReq = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/readings")
        {
            Content = JsonContent.Create(new SubmitReadingRequest("electricity", 12250, TestFactoryHelper.TestReadingDate))
        };
        conflictReq.Headers.Add("Idempotency-Key", "idem-reading-001");
        var conflictRes = await client.SendAsync(conflictReq);
        Assert.Equal(HttpStatusCode.Conflict, conflictRes.StatusCode);
        Assert.Equal("application/problem+json", conflictRes.Content.Headers.ContentType?.MediaType);
        using (var doc = JsonDocument.Parse(await conflictRes.Content.ReadAsStringAsync()))
        {
            Assert.Equal("IDEMPOTENCY_KEY_CONFLICT", doc.RootElement.GetProperty("errorCode").GetString());
        }

        // 100 kWh * 24p = 2400p + 30 days * 60p = 1800p => 4200p + 210p VAT = 4410p; 4500 + 4410 = 8910p
        var statements = await client.GetFromJsonAsync<StatementListResponse>($"/api/accounts/{accountId}/statements");
        Assert.NotNull(statements);
        Assert.Equal(8910, statements.BalancePence);
        Assert.Equal(2, statements.Statements.Count);
    }

    [Fact]
    public async Task Payment_EnforcesBoundsIdempotencyConflictAndTimeoutRecovery()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        var tooLow = await client.PostAsJsonAsync($"/api/accounts/{accountId}/payments", new SubmitPaymentRequest(99, "tok_visa_4242"));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, tooLow.StatusCode);
        using (var doc = JsonDocument.Parse(await tooLow.Content.ReadAsStringAsync()))
        {
            Assert.Equal("INVALID_PAYMENT_AMOUNT", doc.RootElement.GetProperty("errorCode").GetString());
        }

        var tooHigh = await client.PostAsJsonAsync($"/api/accounts/{accountId}/payments", new SubmitPaymentRequest(500_001, "tok_visa_4242"));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, tooHigh.StatusCode);

        var shortToken = await client.PostAsJsonAsync($"/api/accounts/{accountId}/payments", new SubmitPaymentRequest(1000, "abc"));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, shortToken.StatusCode);
        using (var doc = JsonDocument.Parse(await shortToken.Content.ReadAsStringAsync()))
        {
            Assert.Equal("INVALID_PAYMENT_TOKEN", doc.RootElement.GetProperty("errorCode").GetString());
        }

        await client.PostAsJsonAsync("/api/test/faults", new FaultRuleRequest(
            "payment-gateway", "timeout", DelayMs: 50, RemainingHits: 1));

        using var failedReq = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/payments")
        {
            Content = JsonContent.Create(new SubmitPaymentRequest(2000, "tok_visa_4242"))
        };
        failedReq.Headers.Add("Idempotency-Key", "idem-pay-001");
        var timeoutRes = await client.SendAsync(failedReq);
        Assert.Equal(HttpStatusCode.GatewayTimeout, timeoutRes.StatusCode);

        var accountAfterTimeout = await client.GetFromJsonAsync<AccountSummary>($"/api/accounts/{accountId}");
        Assert.Equal(4500, accountAfterTimeout!.BalancePence);

        // Fault auto-cleared after 1 hit; retry with same Idempotency-Key succeeds
        using var retryReq = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/payments")
        {
            Content = JsonContent.Create(new SubmitPaymentRequest(2000, "tok_visa_4242"))
        };
        retryReq.Headers.Add("Idempotency-Key", "idem-pay-001");
        var okRes = await client.SendAsync(retryReq);
        Assert.Equal(HttpStatusCode.Created, okRes.StatusCode);
        var receipt = await okRes.Content.ReadFromJsonAsync<PaymentReceipt>();
        Assert.Equal(2500, receipt!.NewBalancePence);

        // Reusing key with different amount MUST return 409 Conflict
        using var conflictPay = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/payments")
        {
            Content = JsonContent.Create(new SubmitPaymentRequest(3000, "tok_visa_4242"))
        };
        conflictPay.Headers.Add("Idempotency-Key", "idem-pay-001");
        var conflictRes = await client.SendAsync(conflictPay);
        Assert.Equal(HttpStatusCode.Conflict, conflictRes.StatusCode);
        using (var doc = JsonDocument.Parse(await conflictRes.Content.ReadAsStringAsync()))
        {
            Assert.Equal("IDEMPOTENCY_KEY_CONFLICT", doc.RootElement.GetProperty("errorCode").GetString());
        }
    }

    [Fact]
    public async Task MalformedJsonFault_Returns502WithGenuinelyUnparseableBody()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        await client.PostAsJsonAsync("/api/test/faults", new FaultRuleRequest(
            "tariff-lookup", "malformed-json", DelayMs: 0, RemainingHits: 1));

        var res = await client.GetAsync($"/api/accounts/{accountId}");
        Assert.Equal(HttpStatusCode.BadGateway, res.StatusCode);
        Assert.Equal("application/json", res.Content.Headers.ContentType?.MediaType);

        var rawBody = await res.Content.ReadAsStringAsync();
        Assert.ThrowsAny<JsonException>(() => JsonDocument.Parse(rawBody));
    }
}
