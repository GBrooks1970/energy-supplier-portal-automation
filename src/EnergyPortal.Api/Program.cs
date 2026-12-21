using System.Globalization;
using EnergyPortal.Api;
using Microsoft.AspNetCore.Cors;

const string LocalDevCorsPolicy = "LocalDevCors";
string[] allowedLocalOrigins =
[
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5085",
    "http://127.0.0.1:5085"
];

var builder = WebApplication.CreateBuilder(args);

var configuredFixedUtc = Environment.GetEnvironmentVariable("ENERGY_PORTAL_FIXED_UTC");
if (!builder.Environment.IsProduction() &&
    !string.IsNullOrWhiteSpace(configuredFixedUtc) &&
    DateTimeOffset.TryParse(
        configuredFixedUtc,
        CultureInfo.InvariantCulture,
        DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal,
        out var parsedFixedUtc))
{
    builder.Services.AddSingleton<TimeProvider>(new FixedTimeProvider(parsedFixedUtc));
}
else
{
    builder.Services.AddSingleton(TimeProvider.System);
}

builder.Services.AddSingleton<FaultStore>();
builder.Services.AddSingleton<EnergyStore>();
builder.Services.AddCors(options =>
{
    options.AddPolicy(LocalDevCorsPolicy, policy =>
        policy.WithOrigins(allowedLocalOrigins)
              .WithMethods("GET", "POST", "PUT", "DELETE")
              .WithHeaders("Authorization", "Content-Type", "Idempotency-Key"));
});

var app = builder.Build();
app.UseCors();
app.UseDefaultFiles();
app.UseStaticFiles();

static IResult UnauthorizedProblem() =>
    Results.Problem(
        title: "Authentication required",
        detail: "Provide a valid Bearer token from POST /api/auth/login.",
        statusCode: StatusCodes.Status401Unauthorized,
        type: "https://energy-portal.local/problems/unauthorized",
        extensions: new Dictionary<string, object?> { ["errorCode"] = "UNAUTHORIZED" });

static IResult ForbiddenAccountProblem(string accountId) =>
    Results.Problem(
        title: "Account access forbidden",
        detail: $"Authenticated customer is not permitted to access account '{accountId}'.",
        statusCode: StatusCodes.Status403Forbidden,
        type: "https://energy-portal.local/problems/forbidden",
        extensions: new Dictionary<string, object?> { ["errorCode"] = "ACCOUNT_FORBIDDEN" });

static IResult ToProblem(DomainError error) =>
    Results.Problem(
        title: error.Title,
        detail: error.Detail,
        statusCode: error.StatusCode,
        type: $"https://energy-portal.local/problems/{error.ErrorCode.ToLowerInvariant().Replace('_', '-')}",
        extensions: new Dictionary<string, object?> { ["errorCode"] = error.ErrorCode });

static IResult? AuthorizeAccount(HttpContext ctx, EnergyStore store, string accountId)
{
    var authHeader = ctx.Request.Headers.Authorization.ToString();
    var tokenAccountId = store.ResolveAccountIdFromToken(authHeader);
    if (tokenAccountId is null)
    {
        return UnauthorizedProblem();
    }

    if (!string.Equals(tokenAccountId, accountId, StringComparison.Ordinal))
    {
        return ForbiddenAccountProblem(accountId);
    }

    return null;
}

var apiGroup = app.MapGroup(string.Empty);
if (!app.Environment.IsProduction())
{
    apiGroup.RequireCors(LocalDevCorsPolicy);
}

apiGroup.MapGet("/health", (IHostEnvironment env, FaultStore faults, TimeProvider timeProvider) =>
    Results.Ok(new
    {
        status = "healthy",
        service = "energy-portal-api",
        environment = env.EnvironmentName,
        activeFaults = faults.ActiveCount,
        utcTime = timeProvider.GetUtcNow()
    }));

apiGroup.MapPost("/api/auth/login", (LoginRequest request, EnergyStore store) =>
{
    var result = store.Authenticate(request);
    return result is null ? UnauthorizedProblem() : Results.Ok(result);
});

apiGroup.MapPost("/api/auth/logout", (HttpContext ctx, EnergyStore store) =>
{
    var authHeader = ctx.Request.Headers.Authorization.ToString();
    return store.RevokeToken(authHeader) ? Results.NoContent() : UnauthorizedProblem();
});

apiGroup.MapGet("/api/accounts/{accountId}", async (string accountId, HttpContext ctx, EnergyStore store, FaultStore faults, CancellationToken ct) =>
{
    if (AuthorizeAccount(ctx, store, accountId) is { } authError)
    {
        return authError;
    }

    if (await faults.ApplyIfFaultedAsync("tariff-lookup", ct) is { } faultResult)
    {
        return faultResult;
    }

    var summary = store.GetAccountSummary(accountId);
    return summary is null
        ? Results.Problem(title: "Account not found", statusCode: 404, type: "https://energy-portal.local/problems/not-found")
        : Results.Ok(summary);
});

apiGroup.MapGet("/api/accounts/{accountId}/readings", (string accountId, HttpContext ctx, EnergyStore store) =>
{
    if (AuthorizeAccount(ctx, store, accountId) is { } authError)
    {
        return authError;
    }

    var readings = store.GetReadings(accountId);
    return readings is null
        ? Results.Problem(title: "Account not found", statusCode: 404, type: "https://energy-portal.local/problems/not-found")
        : Results.Ok(readings);
});

apiGroup.MapPost("/api/accounts/{accountId}/readings", async (string accountId, SubmitReadingRequest request, HttpContext ctx, EnergyStore store, FaultStore faults, CancellationToken ct) =>
{
    if (AuthorizeAccount(ctx, store, accountId) is { } authError)
    {
        return authError;
    }

    if (await faults.ApplyIfFaultedAsync("billing-sync", ct) is { } faultResult)
    {
        return faultResult;
    }

    var idempotencyKey = ctx.Request.Headers["Idempotency-Key"].FirstOrDefault();
    var (reading, error) = store.SubmitReading(accountId, request, idempotencyKey);
    if (error is not null || reading is null)
    {
        return ToProblem(error!);
    }

    return Results.Created($"/api/accounts/{accountId}/readings/{reading.ReadingId}", reading);
});

apiGroup.MapGet("/api/accounts/{accountId}/statements", (string accountId, HttpContext ctx, EnergyStore store) =>
{
    if (AuthorizeAccount(ctx, store, accountId) is { } authError)
    {
        return authError;
    }

    var statements = store.GetStatements(accountId);
    return statements is null
        ? Results.Problem(title: "Account not found", statusCode: 404, type: "https://energy-portal.local/problems/not-found")
        : Results.Ok(statements);
});

apiGroup.MapPost("/api/accounts/{accountId}/payments", async (string accountId, SubmitPaymentRequest request, HttpContext ctx, EnergyStore store, FaultStore faults, CancellationToken ct) =>
{
    if (AuthorizeAccount(ctx, store, accountId) is { } authError)
    {
        return authError;
    }

    if (await faults.ApplyIfFaultedAsync("payment-gateway", ct) is { } faultResult)
    {
        return faultResult;
    }

    var idempotencyKey = ctx.Request.Headers["Idempotency-Key"].FirstOrDefault();
    var (receipt, error) = store.SubmitPayment(accountId, request, idempotencyKey);
    if (error is not null || receipt is null)
    {
        return ToProblem(error!);
    }

    return Results.Created($"/api/accounts/{accountId}/payments/{receipt.PaymentId}", receipt);
});

apiGroup.MapPost("/api/quotes", async (QuoteRequest request, FaultStore faults, CancellationToken ct) =>
{
    if (await faults.ApplyIfFaultedAsync("tariff-lookup", ct) is { } faultResult)
    {
        return faultResult;
    }

    var (quote, error) = QuoteCalculator.Calculate(request);
    return error is not null || quote is null ? ToProblem(error!) : Results.Ok(quote);
});

apiGroup.MapPost("/api/accounts/{accountId}/tariff-switch", (string accountId, TariffSwitchRequest request, HttpContext ctx, EnergyStore store) =>
{
    if (AuthorizeAccount(ctx, store, accountId) is { } authError)
    {
        return authError;
    }

    var (account, error) = store.SwitchTariff(accountId, request);
    return error is not null || account is null ? ToProblem(error!) : Results.Ok(account);
});

apiGroup.MapGet("/api/accounts/{accountId}/usage", (string accountId, string? granularity, HttpContext ctx, EnergyStore store) =>
{
    if (AuthorizeAccount(ctx, store, accountId) is { } authError)
    {
        return authError;
    }

    var (usage, error) = store.GetUsageAnalytics(accountId, granularity ?? "day");
    return error is not null || usage is null ? ToProblem(error!) : Results.Ok(usage);
});

apiGroup.MapGet("/api/accounts/{accountId}/direct-debit", (string accountId, HttpContext ctx, EnergyStore store) =>
{
    if (AuthorizeAccount(ctx, store, accountId) is { } authError)
    {
        return authError;
    }

    var dd = store.GetDirectDebit(accountId);
    return dd is null
        ? Results.Problem(title: "Account not found", statusCode: 404, type: "https://energy-portal.local/problems/not-found")
        : Results.Ok(dd);
});

apiGroup.MapPut("/api/accounts/{accountId}/direct-debit", (string accountId, UpdateDirectDebitRequest request, HttpContext ctx, EnergyStore store) =>
{
    if (AuthorizeAccount(ctx, store, accountId) is { } authError)
    {
        return authError;
    }

    var (dd, error) = store.UpdateDirectDebit(accountId, request);
    return error is not null || dd is null ? ToProblem(error!) : Results.Ok(dd);
});

apiGroup.MapGet("/api/accounts/{accountId}/solar-export", (string accountId, HttpContext ctx, EnergyStore store) =>
{
    if (AuthorizeAccount(ctx, store, accountId) is { } authError)
    {
        return authError;
    }

    var summary = store.GetSolarExportSummary(accountId);
    return summary is null
        ? Results.Problem(title: "Account not found", statusCode: 404, type: "https://energy-portal.local/problems/not-found")
        : Results.Ok(summary);
});

apiGroup.MapPost("/api/accounts/{accountId}/solar-export/submissions", async (string accountId, HttpContext ctx, EnergyStore store, FaultStore faults, CancellationToken ct) =>
{
    if (AuthorizeAccount(ctx, store, accountId) is { } authError)
    {
        return authError;
    }

    if (await faults.ApplyIfFaultedAsync("billing-sync", ct) is { } faultResult)
    {
        return faultResult;
    }

    if (!ctx.Request.HasFormContentType)
    {
        return ToProblem(new DomainError(422, "Multipart form required", "Submit solar readings as multipart/form-data with a meterPhoto file.", "INVALID_CONTENT_TYPE"));
    }

    var form = await ctx.Request.ReadFormAsync(ct);
    var quarter = form["quarter"].ToString();
    if (!int.TryParse(form["generationKwh"].ToString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var generationKwh) ||
        !int.TryParse(form["exportKwh"].ToString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var exportKwh))
    {
        return ToProblem(new DomainError(422, "Invalid solar reading values", "generationKwh and exportKwh must be whole integers.", "INVALID_READING_FORMAT"));
    }

    // Photo validation deliberately precedes store idempotency check so validatedPhoto.Sha256Hex
    // participates in the idempotency payload fingerprint (preventing silent reuse with a different photo).
    var photoFile = form.Files.GetFile("meterPhoto");
    var (validatedPhoto, photoError) = await SolarPhotoValidator.ValidateAsync(photoFile, ct);
    if (photoError is not null || validatedPhoto is null)
    {
        return ToProblem(photoError!);
    }

    var idempotencyKey = ctx.Request.Headers["Idempotency-Key"].FirstOrDefault();
    var (submission, error) = store.SubmitSolarExport(accountId, quarter, generationKwh, exportKwh, validatedPhoto, idempotencyKey);
    if (error is not null || submission is null)
    {
        return ToProblem(error!);
    }

    return Results.Created($"/api/accounts/{accountId}/solar-export/submissions/{submission.SubmissionId}", submission);
}).DisableAntiforgery();

var testGroup = app.MapGroup("/api/test")
    .WithMetadata(new DisableCorsAttribute())
    .AddEndpointFilter(async (invocationContext, next) =>
    {
        var httpContext = invocationContext.HttpContext;
        var env = httpContext.RequestServices.GetRequiredService<IHostEnvironment>();
        if (!LocalOnlyGuard.IsAllowed(httpContext, env))
        {
            return LocalOnlyGuard.ForbiddenProblem();
        }

        return await next(invocationContext);
    });

testGroup.MapPost("/reset", (FaultStore faults, EnergyStore store) =>
{
    faults.Clear();
    store.Reset();
    return Results.Ok(new
    {
        status = "ok",
        message = "Test state reset and active faults cleared."
    });
});

testGroup.MapGet("/faults", (FaultStore faults) =>
    Results.Ok(new { faults = faults.List() }));

testGroup.MapPost("/faults", (FaultRuleRequest request, FaultStore faults) =>
{
    var (rule, error) = faults.TryConfigure(request);
    if (error is not null || rule is null)
    {
        return Results.Problem(
            title: "Invalid fault rule",
            detail: error,
            statusCode: StatusCodes.Status422UnprocessableEntity,
            type: "https://energy-portal.local/problems/invalid-fault-rule",
            extensions: new Dictionary<string, object?> { ["errorCode"] = "INVALID_FAULT_RULE" });
    }

    return Results.Ok(rule);
});

testGroup.MapDelete("/faults", (FaultStore faults) =>
{
    faults.Clear();
    return Results.Ok(new
    {
        status = "ok",
        message = "All fault rules cleared."
    });
});

app.MapFallbackToFile("index.html");

app.Run();

public sealed class FixedTimeProvider(DateTimeOffset utcNow) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => utcNow;
}

public partial class Program;
