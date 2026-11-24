using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace EnergyPortal.Api.Tests;

public sealed class DomainAndResilienceTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public DomainAndResilienceTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory.WithWebHostBuilder(b => b.UseEnvironment("Testing"));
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

    [Fact]
    public void BillingCalculator_HandlesFiveDigitMeterRollover()
    {
        var consumption = BillingCalculator.CalculateConsumptionKwh(99_950, 50, isRollover: true);
        Assert.Equal(100, consumption);
    }

    [Fact]
    public async Task SubmitReading_RejectsLowerThanPreviousAndEnforcesAccountIsolation()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        var lowResponse = await client.PostAsJsonAsync($"/api/accounts/{accountId}/readings", new SubmitReadingRequest(
            "electricity", 11900, "2026-11-24"));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, lowResponse.StatusCode);
        using (var doc = JsonDocument.Parse(await lowResponse.Content.ReadAsStringAsync()))
        {
            Assert.Equal("READING_TOO_LOW", doc.RootElement.GetProperty("errorCode").GetString());
        }

        var forbiddenResponse = await client.GetAsync("/api/accounts/GE-100002");
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenResponse.StatusCode);
    }

    [Fact]
    public async Task SubmitReading_ReconcilesBillingAndHonoursIdempotencyKey()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        using var req1 = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/readings")
        {
            Content = JsonContent.Create(new SubmitReadingRequest("electricity", 12100, "2026-11-24"))
        };
        req1.Headers.Add("Idempotency-Key", "idem-reading-001");
        var res1 = await client.SendAsync(req1);
        Assert.Equal(HttpStatusCode.Created, res1.StatusCode);
        var reading1 = await res1.Content.ReadFromJsonAsync<MeterReading>();

        // Duplicate with same Idempotency-Key returns same reading without double-billing
        using var req2 = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/readings")
        {
            Content = JsonContent.Create(new SubmitReadingRequest("electricity", 12100, "2026-11-24"))
        };
        req2.Headers.Add("Idempotency-Key", "idem-reading-001");
        var res2 = await client.SendAsync(req2);
        Assert.Equal(HttpStatusCode.Created, res2.StatusCode);
        var reading2 = await res2.Content.ReadFromJsonAsync<MeterReading>();

        Assert.Equal(reading1!.ReadingId, reading2!.ReadingId);

        // 100 kWh * 24p = 2400p + 30 days * 60p = 1800p => 4200p + 210p VAT = 4410p; 4500 + 4410 = 8910p
        var statements = await client.GetFromJsonAsync<StatementListResponse>($"/api/accounts/{accountId}/statements");
        Assert.NotNull(statements);
        Assert.Equal(8910, statements.BalancePence);
        Assert.Equal(2, statements.Statements.Count);
    }

    [Fact]
    public async Task PaymentGatewayTimeout_LeavesBalanceUnchangedAndRetrySucceeds()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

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
    }
}
