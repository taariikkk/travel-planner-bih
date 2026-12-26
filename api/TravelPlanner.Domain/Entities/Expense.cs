namespace TravelPlanner.Api.Domain.Entities;

/// <summary>Money spent on a trip, in KM.</summary>
public sealed class Expense
{
    public const decimal MaxAmountKm = 100_000m;
    public const int MaxDescriptionLength = 120;

    /// <summary>Kept by the application only, like the limit of trips per user.</summary>
    public const int MaxPerTrip = 500;

    private Expense()
    {
    }

    public Guid Id { get; private set; }
    public Guid TripId { get; private set; }
    public ExpenseCategory Category { get; private set; }
    public decimal AmountKM { get; private set; }
    public string? Description { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public Trip Trip { get; private set; } = null!;

    public static Expense Create(Guid tripId, ExpenseCategory category, decimal amountKm, string? description, DateTimeOffset now)
    {
        var expense = new Expense { Id = Guid.NewGuid(), TripId = tripId, CreatedAt = now };
        expense.Update(category, amountKm, description);
        return expense;
    }

    /// <summary>Replaces every detail; nothing changes when one of them is invalid.</summary>
    public void Update(ExpenseCategory category, decimal amountKm, string? description)
    {
        var note = string.IsNullOrWhiteSpace(description) ? null : description.Trim();
        if (!Enum.IsDefined(category))
            throw new ArgumentOutOfRangeException(nameof(category), category, "Unknown expense category.");
        if (!KmAmount.IsValid(amountKm, MaxAmountKm))
            throw new ArgumentOutOfRangeException(nameof(amountKm), amountKm, $"An expense is 0.01 to {MaxAmountKm} KM, with at most two decimals.");
        if (note?.Length > MaxDescriptionLength)
            throw new ArgumentException($"A description has at most {MaxDescriptionLength} characters.", nameof(description));

        Category = category;
        AmountKM = amountKm;
        Description = note;
    }
}
