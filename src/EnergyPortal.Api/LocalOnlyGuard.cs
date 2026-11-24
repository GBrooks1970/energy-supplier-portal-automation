using System.Net;

namespace EnergyPortal.Api;

public static class LocalOnlyGuard
{
    private static readonly HashSet<string> AllowedEnvironments = new(StringComparer.OrdinalIgnoreCase)
    {
        Environments.Development,
        "Testing"
    };

    private static readonly HashSet<string> AllowedLoopbackHosts = new(StringComparer.OrdinalIgnoreCase)
    {
        "localhost",
        "127.0.0.1",
        "::1",
        "[::1]"
    };

    public static bool IsAllowed(HttpContext context, IHostEnvironment environment)
    {
        if (!AllowedEnvironments.Contains(environment.EnvironmentName))
        {
            return false;
        }

        var host = context.Request.Host.Host;
        if (string.IsNullOrWhiteSpace(host) || !AllowedLoopbackHosts.Contains(host))
        {
            return false;
        }

        var remoteIp = context.Connection.RemoteIpAddress;
        if (remoteIp is not null && !IPAddress.IsLoopback(remoteIp))
        {
            return false;
        }

        return true;
    }

    public static IResult ForbiddenProblem() =>
        Results.Problem(
            title: "Test control endpoint forbidden",
            detail: "Test reset and fault-injection endpoints are permitted only on local loopback hosts in Development or Testing environments.",
            statusCode: StatusCodes.Status403Forbidden,
            type: "https://energy-portal.local/problems/test-control-forbidden",
            extensions: new Dictionary<string, object?> { ["errorCode"] = "TEST_CONTROL_FORBIDDEN" });
}
