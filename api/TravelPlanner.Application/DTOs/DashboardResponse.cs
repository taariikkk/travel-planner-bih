namespace TravelPlanner.Application.DTOs;

/// <summary>What a signed-in user finds first: the trip that matters now, all their trips with their money, and what they saved.</summary>
/// <param name="Today">The date in Sarajevo that the answer was put together for.</param>
/// <param name="Trip">The trip under way, else the nearest upcoming one, else the one without dates that changed last. Null when there is none.</param>
/// <param name="DaysUntilStart">For an upcoming <paramref name="Trip"/>, at least 1.</param>
/// <param name="CurrentDay">For a <paramref name="Trip"/> under way, from 1 to its number of days.</param>
/// <param name="Trips">Every trip of the user, newest change first.</param>
/// <param name="Saved">Saved destinations and places, newest first.</param>
public sealed record DashboardResponse(
    DateOnly Today, TripDetailsResponse? Trip, int? DaysUntilStart, int? CurrentDay, DashboardTotalsResponse Totals,
    IReadOnlyList<TripBudgetSummaryResponse> Trips, IReadOnlyList<SavedPlaceResponse> Saved);

/// <summary>What all trips together have cost and are planned to cost. A trip without a planned budget adds nothing to the plan.</summary>
public sealed record DashboardTotalsResponse(decimal SpentKm, decimal PlannedKm);
