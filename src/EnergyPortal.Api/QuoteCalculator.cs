using System.Text.RegularExpressions;

namespace EnergyPortal.Api;

public static partial class QuoteCalculator
{
    private const int DaysPerYear = 365;

    [GeneratedRegex(@"^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex UkPostcodeRegex();

    public static bool IsValidPostcode(string? rawPostcode)
    {
        var trimmed = rawPostcode?.Trim() ?? string.Empty;
        return UkPostcodeRegex().IsMatch(trimmed);
    }

    public static string NormalizePostcode(string raw)
    {
        var compact = Regex.Replace(raw.Trim().ToUpperInvariant(), @"\s+", "");
        return compact.Length > 3 ? $"{compact[..^3]} {compact[^3..]}" : compact;
    }

    public static (QuoteResponse? Response, DomainError? Error) Calculate(QuoteRequest request)
    {
        var rawPostcode = request.Postcode?.Trim() ?? string.Empty;
        if (!IsValidPostcode(rawPostcode))
        {
            return (null, new DomainError(
                422,
                "Invalid UK postcode",
                $"'{rawPostcode}' is not a valid UK postcode format (e.g. SN15 1GH).",
                "INVALID_POSTCODE"));
        }

        var normalized = NormalizePostcode(rawPostcode);
        var meterType = request.MeterType?.Trim().ToLowerInvariant() ?? string.Empty;
        if (meterType is not ("standard" or "economy7" or "smart"))
        {
            return (null, new DomainError(
                422,
                "Invalid meter type",
                "Meter type must be 'standard', 'economy7', or 'smart'.",
                "INVALID_METER_TYPE"));
        }

        if (request.AnnualElectricityKwh < 500 || request.AnnualElectricityKwh > 50_000)
        {
            return (null, new DomainError(
                422,
                "Annual usage out of range",
                "Annual electricity usage must be between 500 and 50000 kWh.",
                "INVALID_USAGE_RANGE"));
        }

        var (region, standingAdj) = ResolveRegion(normalized);
        var isSmart = meterType == "smart";

        var quotes = new List<TariffQuote>
        {
            BuildQuote(
                tariffCode: "RENEWABLE_FIXED_12M",
                tariffName: "100% Renewable Fixed 12M",
                peakRatePence: 24,
                offPeakRatePence: 24,
                offPeakSharePercent: 0,
                standingChargePencePerDay: 60 + standingAdj,
                annualKwh: request.AnnualElectricityKwh,
                requiresSmartMeter: false,
                eligible: true,
                ineligibilityReason: null),
            BuildQuote(
                tariffCode: "SMART_EV_RENEWABLE",
                tariffName: "Smart EV Renewable",
                peakRatePence: 26,
                offPeakRatePence: 9,
                offPeakSharePercent: 35,
                standingChargePencePerDay: 58 + standingAdj,
                annualKwh: request.AnnualElectricityKwh,
                requiresSmartMeter: true,
                eligible: isSmart,
                ineligibilityReason: isSmart ? null : "Requires a smart meter for half-hourly overnight EV off-peak billing."),
            BuildQuote(
                tariffCode: "HEAT_PUMP_RENEWABLE",
                tariffName: "Heat Pump Renewable",
                peakRatePence: 25,
                offPeakRatePence: 14,
                offPeakSharePercent: 40,
                standingChargePencePerDay: 58 + standingAdj,
                annualKwh: request.AnnualElectricityKwh,
                requiresSmartMeter: true,
                eligible: isSmart,
                ineligibilityReason: isSmart ? null : "Requires a smart meter for split morning/afternoon off-peak windows.")
        };

        return (new QuoteResponse(normalized, region, meterType, request.AnnualElectricityKwh, quotes), null);
    }

    public static (string Name, int UnitRatePence, int OffPeakRatePence, int StandingChargePencePerDay, bool RequiresSmartMeter)? LookupTariff(
        string tariffCode,
        string? postcode = null)
    {
        var standingAdj = !string.IsNullOrWhiteSpace(postcode)
            ? ResolveRegion(NormalizePostcode(postcode)).StandingAdjustmentPence
            : 0;

        return tariffCode switch
        {
            "RENEWABLE_FIXED_12M" => ("100% Renewable Fixed 12M", 24, 24, 60 + standingAdj, false),
            "SMART_EV_RENEWABLE" => ("Smart EV Renewable", 26, 9, 58 + standingAdj, true),
            "HEAT_PUMP_RENEWABLE" => ("Heat Pump Renewable", 25, 14, 58 + standingAdj, true),
            _ => null
        };
    }

    /// <summary>
    /// Computes indicative annual and monthly tariff quotes.
    /// Annual UK 5% domestic VAT truncates down to whole pence ((subtotal * 5) / 100),
    /// matching BillingCalculator; indicative monthly figures round half-up ((annualPence + 6) / 12).
    /// </summary>
    private static TariffQuote BuildQuote(
        string tariffCode,
        string tariffName,
        int peakRatePence,
        int offPeakRatePence,
        int offPeakSharePercent,
        int standingChargePencePerDay,
        int annualKwh,
        bool requiresSmartMeter,
        bool eligible,
        string? ineligibilityReason)
    {
        checked
        {
            var offPeakKwh = (annualKwh * offPeakSharePercent) / 100;
            var peakKwh = annualKwh - offPeakKwh;
            var energyPence = (peakKwh * peakRatePence) + (offPeakKwh * offPeakRatePence);
            var standingPence = standingChargePencePerDay * DaysPerYear;
            var subtotal = energyPence + standingPence;
            var vat = (subtotal * BillingCalculator.UkDomesticVatPercent) / 100;
            var annualPence = subtotal + vat;
            var monthlyPence = (annualPence + 6) / 12;

            return new TariffQuote(
                tariffCode,
                tariffName,
                peakRatePence,
                offPeakRatePence,
                standingChargePencePerDay,
                annualPence,
                monthlyPence,
                requiresSmartMeter,
                eligible,
                ineligibilityReason);
        }
    }

    private static (string Region, int StandingAdjustmentPence) ResolveRegion(string normalizedPostcode)
    {
        var outward = normalizedPostcode.Split(' ')[0];
        var prefix = new string(outward.TakeWhile(char.IsLetter).ToArray());
        return prefix switch
        {
            "SN" or "GL" or "BS" or "BA" or "EX" or "PL" => ("South West", 2),
            "SW" or "SE" or "E" or "W" or "N" or "NW" or "EC" or "WC" => ("London", -3),
            "M" or "L" or "LS" or "S" => ("North West & Yorkshire", 0),
            _ => ("Great Britain", 0)
        };
    }
}
