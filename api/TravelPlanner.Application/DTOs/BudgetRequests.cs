namespace TravelPlanner.Application.DTOs;

/// <summary>
/// An expense as it should be, new or changed. <paramref name="Category"/> is "accommodation", "food", "transport",
/// "activities" or "other"; a <paramref name="Description"/> that is left out is cleared.
/// </summary>
public sealed record ExpenseRequest(string? Category, decimal? AmountKm, string? Description);

/// <summary>What the traveller means to spend on the whole trip; null removes the plan.</summary>
public sealed record SetBudgetRequest(decimal? PlannedKm);
