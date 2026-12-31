namespace TravelPlanner.Application.DTOs;

/// <summary>
/// An expense as it should be, new or changed. <paramref name="Category"/> is "accommodation", "food", "transport",
/// "activities" or "other"; a <paramref name="Description"/> or a <paramref name="DayNumber"/> that is left out is cleared.
/// </summary>
public sealed record ExpenseRequest(string? Category, decimal? AmountKm, string? Description, int? DayNumber = null);

/// <summary>What the traveller means to spend on the whole trip; null removes the plan.</summary>
public sealed record SetBudgetRequest(decimal? PlannedKm);
