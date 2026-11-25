using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace EnergyPortal.Api.Tests;

public sealed class Phase3SolarFitTests : IClassFixture<WebApplicationFactory<Program>>
{
    private static readonly byte[] MinimalValidPng =
    [
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
        0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52
    ];

    private readonly WebApplicationFactory<Program> _factory;

    public Phase3SolarFitTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory.WithWebHostBuilder(b => b.UseEnvironment("Testing"));
    }

    private async Task<(HttpClient Client, string AccountId)> LoginAsAliceAsync()
    {
        var client = _factory.CreateClient();
        await client.PostAsync("/api/test/reset", null);
        var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest("alice.green@example.uk", "GreenEnergy!2026"));
        var payload = await login.Content.ReadFromJsonAsync<LoginResponse>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", payload!.Token);
        return (client, payload.AccountId);
    }

    private static MultipartFormDataContent BuildSolarForm(
        string quarter,
        int generationKwh,
        int exportKwh,
        byte[] fileBytes,
        string fileName,
        string contentType)
    {
        var form = new MultipartFormDataContent
        {
            { new StringContent(quarter), "quarter" },
            { new StringContent(generationKwh.ToString()), "generationKwh" },
            { new StringContent(exportKwh.ToString()), "exportKwh" }
        };
        var fileContent = new ByteArrayContent(fileBytes);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        form.Add(fileContent, "meterPhoto", fileName);
        return form;
    }

    [Fact]
    public async Task SubmitSolarExport_ValidPngCreditsBalanceAndHonoursIdempotency()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        // Alice starts at gen=4200, exp=1900, balance=4500p; +100 gen (@7p=700p) + 50 exp (@15p=750p) => 1450p credit => 3050p
        using var req1 = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/solar-export/submissions")
        {
            Content = BuildSolarForm("2026-Q4", 4300, 1950, MinimalValidPng, "meter.png", "image/png")
        };
        req1.Headers.Add("Idempotency-Key", "solar-idem-001");
        var res1 = await client.SendAsync(req1);
        Assert.Equal(HttpStatusCode.Created, res1.StatusCode);
        var sub1 = await res1.Content.ReadFromJsonAsync<SolarExportSubmission>();
        Assert.NotNull(sub1);
        Assert.Equal(1450, sub1.TotalCreditPence);
        Assert.Equal(3050, sub1.NewBalancePence);
        Assert.Equal("image/png", sub1.PhotoContentType);
        Assert.Equal(64, sub1.PhotoSha256.Length);

        using var req2 = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/solar-export/submissions")
        {
            Content = BuildSolarForm("2026-Q4", 4300, 1950, MinimalValidPng, "meter.png", "image/png")
        };
        req2.Headers.Add("Idempotency-Key", "solar-idem-001");
        var res2 = await client.SendAsync(req2);
        Assert.Equal(HttpStatusCode.Created, res2.StatusCode);
        var sub2 = await res2.Content.ReadFromJsonAsync<SolarExportSubmission>();
        Assert.Equal(sub1.SubmissionId, sub2!.SubmissionId);

        var acct = await client.GetFromJsonAsync<AccountSummary>($"/api/accounts/{accountId}");
        Assert.Equal(3050, acct!.BalancePence);
    }

    [Fact]
    public async Task SubmitSolarExport_RejectsUnsupportedMimeAndSpoofedMagicBytes()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        using var txtForm = BuildSolarForm("2026-Q4", 4300, 1950, Encoding.UTF8.GetBytes("hello"), "notes.txt", "text/plain");
        var txtRes = await client.PostAsync($"/api/accounts/{accountId}/solar-export/submissions", txtForm);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, txtRes.StatusCode);
        using (var doc = JsonDocument.Parse(await txtRes.Content.ReadAsStringAsync()))
        {
            Assert.Equal("UNSUPPORTED_PHOTO_TYPE", doc.RootElement.GetProperty("errorCode").GetString());
        }

        using var spoofForm = BuildSolarForm("2026-Q4", 4300, 1950, Encoding.UTF8.GetBytes("not actually a png"), "fake.png", "image/png");
        var spoofRes = await client.PostAsync($"/api/accounts/{accountId}/solar-export/submissions", spoofForm);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, spoofRes.StatusCode);
        using (var doc = JsonDocument.Parse(await spoofRes.Content.ReadAsStringAsync()))
        {
            Assert.Equal("INVALID_PHOTO_SIGNATURE", doc.RootElement.GetProperty("errorCode").GetString());
        }
    }

    [Fact]
    public async Task SubmitSolarExport_RejectsExportExceedingGeneration()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        // +50 generation, +80 export -> physically impossible
        using var form = BuildSolarForm("2026-Q4", 4250, 1980, MinimalValidPng, "meter.png", "image/png");
        var res = await client.PostAsync($"/api/accounts/{accountId}/solar-export/submissions", form);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, res.StatusCode);
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        Assert.Equal("EXPORT_EXCEEDS_GENERATION", doc.RootElement.GetProperty("errorCode").GetString());
    }
}
