namespace TravelPlanner.Api.Domain.Entities;

/// <summary>An amount of money in KM (BAM).</summary>
public static class KmAmount
{
    /// <summary>Above zero, up to <paramref name="max"/>, in whole feninga. A third decimal is refused, never rounded.</summary>
    public static bool IsValid(decimal amount, decimal max) =>
        amount > 0 && amount <= max && decimal.Round(amount, 2) == amount;
}
