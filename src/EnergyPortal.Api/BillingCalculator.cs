namespace EnergyPortal.Api;

public sealed record BillingLineItems(
    int ConsumptionKwh,
    int EnergyChargePence,
    int StandingChargePence,
    int VatPence,
    int TotalPence);

public static class BillingCalculator
{
    public const int FiveDigitDialModulus = 100_000;
    public const int SixDigitDialModulus = 1_000_000;
    public const int MaxMeterReadingKwh = 999_999;
    public const int UkDomesticVatPercent = 5;

    public static bool CanCalculateConsumption(int previousKwh, int currentKwh, bool isRollover)
    {
        if (previousKwh < 0 || previousKwh > MaxMeterReadingKwh ||
            currentKwh < 0 || currentKwh > MaxMeterReadingKwh)
        {
            return false;
        }

        return currentKwh >= previousKwh || isRollover;
    }

    public static int CalculateConsumptionKwh(int previousKwh, int currentKwh, bool isRollover)
    {
        if (previousKwh < 0 || previousKwh > MaxMeterReadingKwh)
        {
            throw new ArgumentOutOfRangeException(nameof(previousKwh), $"Previous reading must be between 0 and {MaxMeterReadingKwh} kWh.");
        }

        if (currentKwh < 0 || currentKwh > MaxMeterReadingKwh)
        {
            throw new ArgumentOutOfRangeException(nameof(currentKwh), $"Current reading must be between 0 and {MaxMeterReadingKwh} kWh.");
        }

        if (currentKwh >= previousKwh)
        {
            return currentKwh - previousKwh;
        }

        if (isRollover)
        {
            // Dial-tier rollover: 5-digit dials (< 100,000) roll over at 100,000; 6-digit dials (100,000..999,999) roll over at 1,000,000.
            var dialModulus = previousKwh < FiveDigitDialModulus
                ? FiveDigitDialModulus
                : SixDigitDialModulus;

            return checked((dialModulus - previousKwh) + currentKwh);
        }

        throw new InvalidOperationException("Current reading cannot be lower than previous reading without rollover.");
    }

    /// <summary>
    /// Computes deterministic integer-pence UK energy billing line items.
    /// UK 5% domestic VAT truncates down to whole pence ((subtotalPence * 5) / 100),
    /// aligned with HMRC VAT Notice 700 section 17.5.
    /// </summary>
    public static BillingLineItems CalculateCharges(
        int consumptionKwh,
        int unitRatePence,
        int standingChargePencePerDay,
        int periodDays)
    {
        var safeDays = Math.Max(0, periodDays);
        checked
        {
            var energyChargePence = consumptionKwh * unitRatePence;
            var standingChargePence = safeDays * standingChargePencePerDay;
            var subtotalPence = energyChargePence + standingChargePence;
            var vatPence = (subtotalPence * UkDomesticVatPercent) / 100;
            var totalPence = subtotalPence + vatPence;

            return new BillingLineItems(
                consumptionKwh,
                energyChargePence,
                standingChargePence,
                vatPence,
                totalPence);
        }
    }
}
