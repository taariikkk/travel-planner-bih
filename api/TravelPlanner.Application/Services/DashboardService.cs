using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Application.Services;

/// <summary>Puts the dashboard together from what the budget, the trips and the saved places already answer.</summary>
public sealed class DashboardService(
    IBudgetService budgets, ITripService trips, ISavedPlaceRepository savedPlaces, TimeProvider clock) : IDashboardService
{
    public async Task<DashboardResponse> GetAsync(Guid userId, CancellationToken cancellationToken)
    {
        var today = clock.GetUtcNow().DateIn(LocalDates.Sarajevo);
        var owned = (await budgets.ListAsync(userId, cancellationToken)).ToList();
        TripDetailsResponse? trip = null;
        while (trip is null && Featured(owned, today) is { } featured)
        {
            trip = await trips.GetAsync(userId, featured.TripId, cancellationToken);
            // Deleted in another tab since the list was read.
            if (trip is null)
                owned.Remove(featured);
        }

        return new DashboardResponse(
            today, trip, DaysUntilStart(trip, today), CurrentDay(trip, today),
            new DashboardTotalsResponse(owned.Sum(item => item.TotalKm), owned.Sum(item => item.PlannedKm ?? 0m)),
            owned,
            await savedPlaces.ListForUserAsync(userId, cancellationToken));
    }

    // The order of groupTrips in web/app/lib/trips.ts, so that the first tab is the trip that opens. A trip under way started
    // before every upcoming one, so the earliest start finds both.
    private static TripBudgetSummaryResponse? Featured(IReadOnlyList<TripBudgetSummaryResponse> owned, DateOnly today) =>
        owned.Where(trip => trip.EndDate >= today).MinBy(trip => trip.StartDate)
        ?? owned.Where(trip => trip.StartDate is null).MaxBy(trip => trip.UpdatedAt);

    private static int? DaysUntilStart(TripDetailsResponse? trip, DateOnly today) =>
        trip is { StartDate: { } start } && start > today ? start.DayNumber - today.DayNumber : null;

    private static int? CurrentDay(TripDetailsResponse? trip, DateOnly today) =>
        trip is { StartDate: { } start, EndDate: { } end } && start <= today && today <= end ? today.DayNumber - start.DayNumber + 1 : null;
}
