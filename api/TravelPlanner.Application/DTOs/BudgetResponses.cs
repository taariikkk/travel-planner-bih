namespace TravelPlanner.Application.DTOs;

/// <summary>One trip in the budget overview. <paramref name="PlannedKm"/> is null when the trip has no plan.</summary>
public sealed record TripBudgetSummaryResponse(
    Guid TripId, string Title, DateOnly? StartDate, DateOnly? EndDate, int DayCount,
    decimal? PlannedKm, decimal TotalKm, DateTimeOffset UpdatedAt);

public sealed record ExpenseResponse(Guid Id, string Category, decimal AmountKm, string? Description, DateTimeOffset CreatedAt);

public sealed record CategoryTotalResponse(string Category, decimal AmountKm);

/// <summary>
/// The whole budget of a trip. <paramref name="ByCategory"/> always holds every category in the same order, also those
/// without expenses; <paramref name="Expenses"/> are newest first.
/// </summary>
public sealed record TripBudgetResponse(
    Guid TripId, string Title, DateOnly? StartDate, DateOnly? EndDate, int DayCount, int Travelers,
    decimal? PlannedKm, decimal TotalKm, IReadOnlyList<CategoryTotalResponse> ByCategory, IReadOnlyList<ExpenseResponse> Expenses);
