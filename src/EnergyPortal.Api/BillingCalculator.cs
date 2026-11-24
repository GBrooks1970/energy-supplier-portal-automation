namespace EnergyPortal.Api;

public sealed record BillingLineItems(
    int ConsumptionKwh,
    int EnergyChargePence,
    int StandingChargePence,
    int VatPence,
    int TotalPence);

public static class BillingCalculator
{
    public const int MeterDialModulus = 100_000;
    public const int UkDomesticVatPercent = 5;

    public static int CalculateConsumptionKwh(int previousKwh, int currentKwh, bool isRollover)
    {
        if (currentKwh >= previousKwh)
        {
            return currentKwh - previousKwh;
        }

        if (isRollover && previousKwh < MeterDialModulus)
        {
            return (MeterDialModulus - previousKwh) + currentKwh;
        }

        throw new InvalidOperationException("Current reading cannot be lower than previous reading without rollover.");
    }

    public static BillingLineItems CalculateCharges(
        int consumptionKwh,
        int unitRatePence,
        int standingChargePencePerDay,
        int periodDays)
    {
        var safeDays = Math.Max(0, periodDays);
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
