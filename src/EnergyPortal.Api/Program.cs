using EnergyPortal.Api;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<FaultStore>();

var app = builder.Build();

app.MapGet("/health", (IHostEnvironment env, FaultStore faults) =>
    Results.Ok(new
    {
        status = "healthy",
        service = "energy-portal-api",
        environment = env.EnvironmentName,
        activeFaults = faults.ActiveCount,
        utcTime = DateTimeOffset.UtcNow
    }));

var testGroup = app.MapGroup("/api/test")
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

testGroup.MapPost("/reset", (FaultStore faults) =>
{
    faults.Clear();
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

app.Run();

public partial class Program;
