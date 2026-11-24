using System.Net;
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
        _factory = factory.WithWebHostBuilder(b => b.UseEnvironment("Testing"));
    }

    [Fact]
    public async Task Health_ReturnsHealthyStatusAndZeroActiveFaultsByDefault()
    {
        using var client = _factory.CreateClient();
        await client.PostAsync("/api/test/reset", null);

        var response = await client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("healthy", doc.RootElement.GetProperty("status").GetString());
        Assert.Equal("energy-portal-api", doc.RootElement.GetProperty("service").GetString());
        Assert.Equal(0, doc.RootElement.GetProperty("activeFaults").GetInt32());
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
    public async Task TestControlEndpoints_RefuseProductionEnvironmentWith403()
    {
        using var prodFactory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(b => b.UseEnvironment("Production"));
        using var client = prodFactory.CreateClient();

        var resetResponse = await client.PostAsync("/api/test/reset", null);
        var faultsResponse = await client.GetAsync("/api/test/faults");

        Assert.Equal(HttpStatusCode.Forbidden, resetResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, faultsResponse.StatusCode);
    }
}
