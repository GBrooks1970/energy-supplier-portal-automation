using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace EnergyPortal.Api.Tests;

public sealed class Phase2DomainTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public Phase2DomainTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory.WithWebHostBuilder(b => b.UseEnvironment("Testing"));
    }

    private async Task<(HttpClient Client, string AccountId)> LoginAsync(string email, string password)
    {
        var client = _factory.CreateClient();
        await client.PostAsync("/api/test/reset", null);
        var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, password));
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var payload = await login.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.NotNull(payload);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", payload.Token);
        return (client, payload.AccountId);
    }

    [Fact]
    public async Task Quotes_CalculatesRegionalSmartTariffsAndMarksIneligibleForStandardMeters()
    {
        using var client = _factory.CreateClient();

        var smartRes = await client.PostAsJsonAsync("/api/quotes", new QuoteRequest("sn151gh", "smart", 3200, HasEv: true));
        Assert.Equal(HttpStatusCode.OK, smartRes.StatusCode);
        var smartPayload = await smartRes.Content.ReadFromJsonAsync<QuoteResponse>();
        Assert.NotNull(smartPayload);
        Assert.Equal("SN15 1GH", smartPayload.Postcode);
        Assert.Equal("South West", smartPayload.Region);
        Assert.Equal(3, smartPayload.Quotes.Count);
        Assert.All(smartPayload.Quotes, q => Assert.True(q.Eligible));

        var stdRes = await client.PostAsJsonAsync("/api/quotes", new QuoteRequest("SW1A 1AA", "standard", 2900));
        Assert.Equal(HttpStatusCode.OK, stdRes.StatusCode);
        var stdPayload = await stdRes.Content.ReadFromJsonAsync<QuoteResponse>();
        Assert.NotNull(stdPayload);
        Assert.Equal("London", stdPayload.Region);
        Assert.Single(stdPayload.Quotes, q => q.Eligible);
    }

    [Fact]
    public async Task Quotes_RejectsInvalidPostcodeWith422()
    {
        using var client = _factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/quotes", new QuoteRequest("NOT-A-POSTCODE", "smart", 3000));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, res.StatusCode);
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        Assert.Equal("INVALID_POSTCODE", doc.RootElement.GetProperty("errorCode").GetString());
    }

    [Fact]
    public async Task TariffSwitch_AllowsSmartCustomerAndRejectsNonSmartCustomer()
    {
        var (aliceClient, aliceId) = await LoginAsync("alice.green@example.uk", "GreenEnergy!2026");
        using (aliceClient)
        {
            var switchRes = await aliceClient.PostAsJsonAsync(
                $"/api/accounts/{aliceId}/tariff-switch",
                new TariffSwitchRequest("SMART_EV_RENEWABLE"));
            Assert.Equal(HttpStatusCode.OK, switchRes.StatusCode);
            var updated = await switchRes.Content.ReadFromJsonAsync<AccountSummary>();
            Assert.Equal("Smart EV Renewable", updated!.TariffName);
        }

        var (bobClient, bobId) = await LoginAsync("bob.wind@example.uk", "WindPower!2026");
        using (bobClient)
        {
            var rejectRes = await bobClient.PostAsJsonAsync(
                $"/api/accounts/{bobId}/tariff-switch",
                new TariffSwitchRequest("SMART_EV_RENEWABLE"));
            Assert.Equal(HttpStatusCode.UnprocessableEntity, rejectRes.StatusCode);
            using var doc = JsonDocument.Parse(await rejectRes.Content.ReadAsStringAsync());
            Assert.Equal("SMART_METER_REQUIRED", doc.RootElement.GetProperty("errorCode").GetString());
        }
    }

    [Fact]
    public async Task UsageAnalytics_ReturnsDayWeekMonthTotalsAndRejectsInvalidGranularity()
    {
        var (client, accountId) = await LoginAsync("alice.green@example.uk", "GreenEnergy!2026");
        using var _ = client;

        foreach (var g in new[] { "day", "week", "month" })
        {
            var res = await client.GetAsync($"/api/accounts/{accountId}/usage?granularity={g}");
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var payload = await res.Content.ReadFromJsonAsync<UsageAnalyticsResponse>();
            Assert.NotNull(payload);
            Assert.Equal(g, payload.Granularity);
            Assert.Equal(payload.Buckets.Sum(b => b.Kwh), payload.TotalKwh);
            Assert.Equal(payload.Buckets.Sum(b => b.CostPence), payload.TotalCostPence);
        }

        var invalidRes = await client.GetAsync($"/api/accounts/{accountId}/usage?granularity=decade");
        Assert.Equal(HttpStatusCode.UnprocessableEntity, invalidRes.StatusCode);
    }

    [Fact]
    public async Task DirectDebit_UpdatesWithinBoundsAndRejectsOutOfRangeValues()
    {
        var (client, accountId) = await LoginAsync("alice.green@example.uk", "GreenEnergy!2026");
        using var _ = client;

        var updateRes = await client.PutAsJsonAsync(
            $"/api/accounts/{accountId}/direct-debit",
            new UpdateDirectDebitRequest(9500, 14));
        Assert.Equal(HttpStatusCode.OK, updateRes.StatusCode);
        var updated = await updateRes.Content.ReadFromJsonAsync<DirectDebitArrangement>();
        Assert.Equal(9500, updated!.MonthlyAmountPence);
        Assert.Equal(14, updated.CollectionDay);

        var lowRes = await client.PutAsJsonAsync(
            $"/api/accounts/{accountId}/direct-debit",
            new UpdateDirectDebitRequest(500, 14));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, lowRes.StatusCode);

        var badDayRes = await client.PutAsJsonAsync(
            $"/api/accounts/{accountId}/direct-debit",
            new UpdateDirectDebitRequest(9500, 31));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, badDayRes.StatusCode);
    }
}
