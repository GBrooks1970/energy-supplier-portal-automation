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

    public void Clear() => _rules.Clear();
}
