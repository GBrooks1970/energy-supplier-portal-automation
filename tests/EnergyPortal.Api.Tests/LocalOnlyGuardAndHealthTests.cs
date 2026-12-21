using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace EnergyPortal.Api.Tests;

public sealed class LocalOnlyGuardAndHealthTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public LocalOnlyGuardAndHealthTests(WebApplicationFactory<Program> factory)
    {
        _factory = TestFactoryHelper.WithTestingClock(factory);
    }

    [Fact]
    public async Task Health_ReturnsHealthyStatusDeterministicTimeAndZeroActiveFaultsByDefault()
    {
        using var client = _factory.CreateClient();
        await client.PostAsync("/api/test/reset", null);

        var response = await client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("healthy", doc.RootElement.GetProperty("status").GetString());
        Assert.Equal("energy-portal-api", doc.RootElement.GetProperty("service").GetString());
        Assert.Equal(0, doc.RootElement.GetProperty("activeFaults").GetInt32());
        Assert.Equal(TestFactoryHelper.FixedTestUtc, doc.RootElement.GetProperty("utcTime").GetDateTimeOffset());
    }

    [Fact]
    public async Task TestFaults_ConfigureListAndClear_WorkOnLocalhostInTesting()
    {
        using var client = _factory.CreateClient();
        await client.PostAsync("/api/test/reset", null);

        var configureResponse = await client.PostAsJsonAsync("/api/test/faults", new
        {
            target = "billing-sync",
            mode = "http-503",
            delayMs = 50,
            remainingHits = 2
        });
        Assert.Equal(HttpStatusCode.OK, configureResponse.StatusCode);

        var listResponse = await client.GetAsync("/api/test/faults");
        Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
        using (var listDoc = JsonDocument.Parse(await listResponse.Content.ReadAsStringAsync()))
        {
            var faults = listDoc.RootElement.GetProperty("faults");
            Assert.Equal(1, faults.GetArrayLength());
            Assert.Equal("billing-sync", faults[0].GetProperty("target").GetString());
        }

        var clearResponse = await client.DeleteAsync("/api/test/faults");
        Assert.Equal(HttpStatusCode.OK, clearResponse.StatusCode);

        var healthResponse = await client.GetAsync("/health");
        using var healthDoc = JsonDocument.Parse(await healthResponse.Content.ReadAsStringAsync());
        Assert.Equal(0, healthDoc.RootElement.GetProperty("activeFaults").GetInt32());
    }

    [Fact]
    public async Task TestFaults_InvalidTarget_Returns422ProblemDetails()
    {
        using var client = _factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/test/faults", new
        {
            target = "unknown-service",
            mode = "http-503"
        });

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task TestControlEndpoints_RefuseNonLocalHostHeaderWith403()
    {
        using var client = _factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/test/reset");
        request.Headers.Host = "portal.goodenergy.example";

        var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task TestControlEndpoints_RefuseNonLoopbackOriginWith403AndNoWildcardCors()
    {
        using var client = _factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/test/reset");
        request.Headers.Add("Origin", "https://evil.example");

        var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.False(response.Headers.Contains("Access-Control-Allow-Origin"));

        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("TEST_CONTROL_FORBIDDEN", doc.RootElement.GetProperty("errorCode").GetString());
    }

    [Fact]
    public async Task Cors_AllowsExplicitLoopbackOriginOnApiRoutesOnlyAndDisablesCorsOnTestRoutes()
    {
        using var client = _factory.CreateClient();

        using var allowedReq = new HttpRequestMessage(HttpMethod.Get, "/health");
        allowedReq.Headers.Add("Origin", "http://localhost:5173");
        var allowedRes = await client.SendAsync(allowedReq);
        Assert.Equal(HttpStatusCode.OK, allowedRes.StatusCode);
        Assert.True(allowedRes.Headers.TryGetValues("Access-Control-Allow-Origin", out var allowedOrigins));
        Assert.Equal("http://localhost:5173", Assert.Single(allowedOrigins));

        using var blockedReq = new HttpRequestMessage(HttpMethod.Get, "/health");
        blockedReq.Headers.Add("Origin", "https://evil.example");
        var blockedRes = await client.SendAsync(blockedReq);
        Assert.Equal(HttpStatusCode.OK, blockedRes.StatusCode);
        Assert.False(blockedRes.Headers.Contains("Access-Control-Allow-Origin"));

        // Even with a valid loopback Origin, /api/test/* disables CORS headers
        using var testRouteReq = new HttpRequestMessage(HttpMethod.Post, "/api/test/reset");
        testRouteReq.Headers.Add("Origin", "http://localhost:5173");
        var testRouteRes = await client.SendAsync(testRouteReq);
        Assert.Equal(HttpStatusCode.OK, testRouteRes.StatusCode);
        Assert.False(testRouteRes.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task TestControlEndpoints_RefuseProductionEnvironmentAndOmitCors()
    {
        using var prodFactory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(b => b.UseEnvironment("Production"));
        using var client = prodFactory.CreateClient();

        var resetResponse = await client.PostAsync("/api/test/reset", null);
        var faultsResponse = await client.GetAsync("/api/test/faults");

        Assert.Equal(HttpStatusCode.Forbidden, resetResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, faultsResponse.StatusCode);

        using var prodCorsReq = new HttpRequestMessage(HttpMethod.Get, "/health");
        prodCorsReq.Headers.Add("Origin", "http://localhost:5173");
        var prodCorsRes = await client.SendAsync(prodCorsReq);
        Assert.Equal(HttpStatusCode.OK, prodCorsRes.StatusCode);
        Assert.False(prodCorsRes.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task AuthLogout_RevokesBearerTokenAndRejectsSubsequentCallsWith401()
    {
        using var client = _factory.CreateClient();
        await client.PostAsync("/api/test/reset", null);

        var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest("alice.green@example.uk", "GreenEnergy!2026"));
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var session = await login.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.NotNull(session);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.Token);
        var beforeLogout = await client.GetAsync($"/api/accounts/{session.AccountId}");
        Assert.Equal(HttpStatusCode.OK, beforeLogout.StatusCode);

        var logoutRes = await client.PostAsync("/api/auth/logout", null);
        Assert.Equal(HttpStatusCode.NoContent, logoutRes.StatusCode);

        var afterLogout = await client.GetAsync($"/api/accounts/{session.AccountId}");
        Assert.Equal(HttpStatusCode.Unauthorized, afterLogout.StatusCode);

        var secondLogout = await client.PostAsync("/api/auth/logout", null);
        Assert.Equal(HttpStatusCode.Unauthorized, secondLogout.StatusCode);
    }
}
