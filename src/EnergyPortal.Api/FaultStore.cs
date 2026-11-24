using System.Collections.Concurrent;

namespace EnergyPortal.Api;

public sealed record FaultRuleRequest(
    string Target,
    string Mode,
    int DelayMs = 0,
    int? RemainingHits = null);

public sealed record FaultRule(
    string Target,
    string Mode,
    int DelayMs,
    int? RemainingHits,
    DateTimeOffset ConfiguredAtUtc);

public sealed class FaultStore
{
    public static readonly HashSet<string> ValidTargets = new(StringComparer.Ordinal)
    {
        "billing-sync",
        "payment-gateway",
        "tariff-lookup"
    };

    public static readonly HashSet<string> ValidModes = new(StringComparer.Ordinal)
    {
        "http-503",
        "timeout",
        "malformed-json"
    };

    private readonly ConcurrentDictionary<string, FaultRule> _rules = new(StringComparer.Ordinal);
    private readonly object _consumeLock = new();

    public int ActiveCount => _rules.Count;

    public IReadOnlyList<FaultRule> List() =>
        _rules.Values.OrderBy(r => r.Target, StringComparer.Ordinal).ToList();

    public (FaultRule? Rule, string? ValidationError) TryConfigure(FaultRuleRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Target) || !ValidTargets.Contains(request.Target))
        {
            return (null, $"Unsupported fault target '{request.Target}'.");
        }

        if (string.IsNullOrWhiteSpace(request.Mode) || !ValidModes.Contains(request.Mode))
        {
            return (null, $"Unsupported fault mode '{request.Mode}'.");
        }

        if (request.DelayMs < 0 || request.DelayMs > 10_000)
        {
            return (null, "delayMs must be between 0 and 10000.");
        }

        if (request.RemainingHits is <= 0)
        {
            return (null, "remainingHits must be greater than or equal to 1 when specified.");
        }

        var rule = new FaultRule(
            request.Target,
            request.Mode,
            request.DelayMs,
            request.RemainingHits,
            DateTimeOffset.UtcNow);

        _rules[rule.Target] = rule;
        return (rule, null);
    }

    public FaultRule? ConsumeFault(string target)
    {
        lock (_consumeLock)
        {
            if (!_rules.TryGetValue(target, out var rule))
            {
                return null;
            }

            if (rule.RemainingHits is int hits)
            {
                if (hits <= 1)
                {
                    _rules.TryRemove(target, out _);
                }
                else
                {
                    _rules[target] = rule with { RemainingHits = hits - 1 };
                }
            }

            return rule;
        }
    }

    public async Task<IResult?> ApplyIfFaultedAsync(string target, CancellationToken cancellationToken)
    {
        var fault = ConsumeFault(target);
        if (fault is null)
        {
            return null;
        }

        if (fault.DelayMs > 0)
        {
            await Task.Delay(fault.DelayMs, cancellationToken);
        }

        return fault.Mode switch
        {
            "http-503" => Results.Problem(
                title: "Downstream service unavailable",
                detail: $"Simulated 503 outage on '{target}'. Please retry shortly.",
                statusCode: StatusCodes.Status503ServiceUnavailable,
                type: "https://energy-portal.local/problems/downstream-unavailable",
                extensions: new Dictionary<string, object?> { ["errorCode"] = "DOWNSTREAM_UNAVAILABLE", ["target"] = target }),
            "timeout" => Results.Problem(
                title: "Downstream service timed out",
                detail: $"Simulated timeout on '{target}'. No account changes were applied.",
                statusCode: StatusCodes.Status504GatewayTimeout,
                type: "https://energy-portal.local/problems/downstream-timeout",
                extensions: new Dictionary<string, object?> { ["errorCode"] = "DOWNSTREAM_TIMEOUT", ["target"] = target }),
            "malformed-json" => Results.Problem(
                title: "Downstream service returned malformed data",
                detail: $"Simulated malformed payload from '{target}'.",
                statusCode: StatusCodes.Status503ServiceUnavailable,
                type: "https://energy-portal.local/problems/downstream-malformed",
                extensions: new Dictionary<string, object?> { ["errorCode"] = "DOWNSTREAM_MALFORMED", ["target"] = target }),
            _ => null
        };
    }

    public void Clear() => _rules.Clear();
}
