using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace EnergyPortal.Api.Tests;

public sealed class Phase3SolarFitTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public Phase3SolarFitTests(WebApplicationFactory<Program> factory)
    {
        _factory = TestFactoryHelper.WithTestingClock(factory);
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
    public async Task SubmitSolarExport_ValidPngCreditsBalanceHonoursIdempotencyAndRejectsConflict()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        // Alice starts at gen=4200, exp=1900, balance=4500p; +100 gen (@7p=700p) + 50 exp (@15p=750p) => 1450p credit => 3050p
        using var req1 = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/solar-export/submissions")
        {
            Content = BuildSolarForm("2026-Q4", 4300, 1950, TestFactoryHelper.MinimalValidPng, "meter.png", "image/png")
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

        // Identical retry returns cached 201
        using var req2 = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/solar-export/submissions")
        {
            Content = BuildSolarForm("2026-Q4", 4300, 1950, TestFactoryHelper.MinimalValidPng, "meter.png", "image/png")
        };
        req2.Headers.Add("Idempotency-Key", "solar-idem-001");
        var res2 = await client.SendAsync(req2);
        Assert.Equal(HttpStatusCode.Created, res2.StatusCode);
        var sub2 = await res2.Content.ReadFromJsonAsync<SolarExportSubmission>();
        Assert.Equal(sub1.SubmissionId, sub2!.SubmissionId);

        // Same key with different generation reading -> 409 Conflict
        using var conflictValReq = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/solar-export/submissions")
        {
            Content = BuildSolarForm("2026-Q4", 4350, 1950, TestFactoryHelper.MinimalValidPng, "meter.png", "image/png")
        };
        conflictValReq.Headers.Add("Idempotency-Key", "solar-idem-001");
        var conflictValRes = await client.SendAsync(conflictValReq);
        Assert.Equal(HttpStatusCode.Conflict, conflictValRes.StatusCode);
        using (var doc = JsonDocument.Parse(await conflictValRes.Content.ReadAsStringAsync()))
        {
            Assert.Equal("IDEMPOTENCY_KEY_CONFLICT", doc.RootElement.GetProperty("errorCode").GetString());
        }

        // Same key with different photo bytes (different SHA-256) -> 409 Conflict
        using var conflictPhotoReq = new HttpRequestMessage(HttpMethod.Post, $"/api/accounts/{accountId}/solar-export/submissions")
        {
            Content = BuildSolarForm("2026-Q4", 4300, 1950, TestFactoryHelper.MinimalValidPngAlt, "meter-alt.png", "image/png")
        };
        conflictPhotoReq.Headers.Add("Idempotency-Key", "solar-idem-001");
        var conflictPhotoRes = await client.SendAsync(conflictPhotoReq);
        Assert.Equal(HttpStatusCode.Conflict, conflictPhotoRes.StatusCode);

        var acct = await client.GetFromJsonAsync<AccountSummary>($"/api/accounts/{accountId}");
        Assert.Equal(3050, acct!.BalancePence);
    }

    [Fact]
    public async Task SubmitSolarExport_AcceptsValidJpegAndWebpPhotos()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        using var jpegForm = BuildSolarForm("2026-Q4", 4250, 1920, TestFactoryHelper.MinimalValidJpeg, "meter.jpg", "image/jpeg");
        var jpegRes = await client.PostAsync($"/api/accounts/{accountId}/solar-export/submissions", jpegForm);
        Assert.Equal(HttpStatusCode.Created, jpegRes.StatusCode);
        var jpegSub = await jpegRes.Content.ReadFromJsonAsync<SolarExportSubmission>();
        Assert.Equal("image/jpeg", jpegSub!.PhotoContentType);

        using var webpForm = BuildSolarForm("2027-Q1", 4300, 1950, TestFactoryHelper.MinimalValidWebp, "meter.webp", "image/webp");
        var webpRes = await client.PostAsync($"/api/accounts/{accountId}/solar-export/submissions", webpForm);
        Assert.Equal(HttpStatusCode.Created, webpRes.StatusCode);
        var webpSub = await webpRes.Content.ReadFromJsonAsync<SolarExportSubmission>();
        Assert.Equal("image/webp", webpSub!.PhotoContentType);
    }

    [Fact]
    public async Task SubmitSolarExport_RejectsValuesAbove999999WithoutIntegerWrap()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        using var overCeilingForm = BuildSolarForm("2026-Q4", 1_000_000, 1950, TestFactoryHelper.MinimalValidPng, "meter.png", "image/png");
        var overCeilingRes = await client.PostAsync($"/api/accounts/{accountId}/solar-export/submissions", overCeilingForm);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, overCeilingRes.StatusCode);
        using (var doc = JsonDocument.Parse(await overCeilingRes.Content.ReadAsStringAsync()))
        {
            Assert.Equal("INVALID_READING_FORMAT", doc.RootElement.GetProperty("errorCode").GetString());
        }

        using var hugeForm = BuildSolarForm("2026-Q4", 400_000_000, 1950, TestFactoryHelper.MinimalValidPng, "meter.png", "image/png");
        var hugeRes = await client.PostAsync($"/api/accounts/{accountId}/solar-export/submissions", hugeForm);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, hugeRes.StatusCode);

        var acct = await client.GetFromJsonAsync<AccountSummary>($"/api/accounts/{accountId}");
        Assert.Equal(4500, acct!.BalancePence);
    }

    [Fact]
    public async Task SubmitSolarExport_RejectsUnsupportedMimeSpoofedBytesEmptyOversizedAndInvalidQuarter()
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

        using var emptyForm = BuildSolarForm("2026-Q4", 4300, 1950, [], "empty.png", "image/png");
        var emptyRes = await client.PostAsync($"/api/accounts/{accountId}/solar-export/submissions", emptyForm);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, emptyRes.StatusCode);
        using (var doc = JsonDocument.Parse(await emptyRes.Content.ReadAsStringAsync()))
        {
            Assert.Equal("EMPTY_PHOTO", doc.RootElement.GetProperty("errorCode").GetString());
        }

        var oversized = new byte[SolarPhotoValidator.MaxPhotoSizeBytes + 1];
        Array.Copy(TestFactoryHelper.MinimalValidPng, oversized, TestFactoryHelper.MinimalValidPng.Length);
        using var largeForm = BuildSolarForm("2026-Q4", 4300, 1950, oversized, "huge.png", "image/png");
        var largeRes = await client.PostAsync($"/api/accounts/{accountId}/solar-export/submissions", largeForm);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, largeRes.StatusCode);
        using (var doc = JsonDocument.Parse(await largeRes.Content.ReadAsStringAsync()))
        {
            Assert.Equal("PHOTO_TOO_LARGE", doc.RootElement.GetProperty("errorCode").GetString());
        }

        using var badQuarterForm = BuildSolarForm("2026-Q9", 4300, 1950, TestFactoryHelper.MinimalValidPng, "meter.png", "image/png");
        var badQuarterRes = await client.PostAsync($"/api/accounts/{accountId}/solar-export/submissions", badQuarterForm);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, badQuarterRes.StatusCode);
        using (var doc = JsonDocument.Parse(await badQuarterRes.Content.ReadAsStringAsync()))
        {
            Assert.Equal("INVALID_QUARTER", doc.RootElement.GetProperty("errorCode").GetString());
        }
    }

    [Fact]
    public async Task SubmitSolarExport_RejectsExportExceedingGeneration()
    {
        var (client, accountId) = await LoginAsAliceAsync();
        using var _ = client;

        // +50 generation, +80 export -> physically impossible
        using var form = BuildSolarForm("2026-Q4", 4250, 1980, TestFactoryHelper.MinimalValidPng, "meter.png", "image/png");
        var res = await client.PostAsync($"/api/accounts/{accountId}/solar-export/submissions", form);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, res.StatusCode);
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        Assert.Equal("EXPORT_EXCEEDS_GENERATION", doc.RootElement.GetProperty("errorCode").GetString());
    }
}
