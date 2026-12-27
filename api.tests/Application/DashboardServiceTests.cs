using System.Globalization;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Tests.Fakes;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

public sealed class DashboardServiceTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 26, 10, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly Today = new(2026, 12, 26);
    private static readonly Guid UserId = Guid.NewGuid();
    private static readonly Guid OtherUserId = Guid.NewGuid();

    private readonly InMemoryTripRepository trips = new();
    private readonly InMemorySavedPlaceRepository savedPlaces = new();
    private readonly Clock clock = new();
    private readonly BudgetService budgets;
    private readonly DashboardService service;

    public DashboardServiceTests()
    {
        budgets = new BudgetService(new InMemoryExpenseRepository(trips), trips, clock);
        service = new DashboardService(budgets, new TripService(trips, clock), savedPlaces, clock);
    }

    [Fact]
    public async Task A_new_user_gets_an_empty_dashboard()
    {
        var dashboard = await GetAsync();

        Assert.Equal((Today, null, null, null), (dashboard.Today, dashboard.Trip, dashboard.DaysUntilStart, dashboard.CurrentDay));
        Assert.Equal(new DashboardTotalsResponse(0m, 0m), dashboard.Totals);
        Assert.Empty(dashboard.Trips);
        Assert.Empty(dashboard.Saved);
    }

    [Fact]
    public async Task A_trip_under_way_is_shown_before_any_other()
    {
        await PlanAsync("Tomorrow", startsIn: 1);
        var underWay = await PlanAsync("Under way", startsIn: -2, dayCount: 3);
        await PlanAsync("Undated", startsIn: null, updated: Now);

        Assert.Equal(underWay, (await GetAsync()).Trip?.Id);
    }

    [Fact]
    public async Task Of_two_trips_under_way_the_one_that_started_first_is_shown()
    {
        await PlanAsync("Later", startsIn: 0, updated: Now);
        var first = await PlanAsync("First", startsIn: -1);

        Assert.Equal(first, (await GetAsync()).Trip?.Id);
    }

    [Fact]
    public async Task With_none_under_way_the_nearest_upcoming_trip_is_shown()
    {
        await PlanAsync("In ten days", startsIn: 10, updated: Now);
        var nearest = await PlanAsync("In three days", startsIn: 3);
        await PlanAsync("Undated", startsIn: null, updated: Now);
        await PlanAsync("Yesterday", startsIn: -1, dayCount: 1, updated: Now);

        Assert.Equal(nearest, (await GetAsync()).Trip?.Id);
    }

    [Fact]
    public async Task With_no_dates_ahead_the_undated_trip_that_changed_last_is_shown()
    {
        var latest = await PlanAsync("Changed today", startsIn: null, updated: Now.AddHours(-1));
        await PlanAsync("Changed last week", startsIn: null, updated: Now.AddDays(-7));
        await PlanAsync("Over", startsIn: -5, updated: Now);

        var dashboard = await GetAsync();

        Assert.Equal((latest, null, null), (dashboard.Trip?.Id, dashboard.DaysUntilStart, dashboard.CurrentDay));
    }

    [Fact]
    public async Task A_trip_that_is_over_is_only_in_the_list()
    {
        var over = await PlanAsync("Over", startsIn: -4, dayCount: 4);

        var dashboard = await GetAsync();

        Assert.Equal((null, null, null), (dashboard.Trip, dashboard.DaysUntilStart, dashboard.CurrentDay));
        Assert.Equal([over], dashboard.Trips.Select(trip => trip.TripId));
    }

    [Theory]
    [InlineData(13, 4, 13, null)]
    [InlineData(1, 4, 1, null)]
    [InlineData(0, 4, null, 1)]
    [InlineData(-1, 4, null, 2)]
    [InlineData(-3, 4, null, 4)]
    [InlineData(0, 1, null, 1)]
    public async Task Days_are_counted_until_the_start_and_then_from_it(int startsIn, int dayCount, int? daysUntilStart, int? currentDay)
    {
        await PlanAsync("Hercegovina", startsIn, dayCount);

        var dashboard = await GetAsync();

        Assert.Equal((daysUntilStart, currentDay), (dashboard.DaysUntilStart, dashboard.CurrentDay));
    }

    // UTC+1 in winter and UTC+2 in summer.
    [Theory]
    [InlineData("2026-12-26T22:59:59Z", "2026-12-27", 1, null)]
    [InlineData("2026-12-26T23:00:00Z", "2026-12-27", null, 1)]
    [InlineData("2027-07-10T21:59:59Z", "2027-07-11", 1, null)]
    [InlineData("2027-07-10T22:00:00Z", "2027-07-11", null, 1)]
    public async Task A_trip_starts_at_midnight_in_Sarajevo(string now, string start, int? daysUntilStart, int? currentDay)
    {
        clock.UtcNow = DateTimeOffset.Parse(now, CultureInfo.InvariantCulture);
        await trips.AddAsync(Trip.Plan(UserId, "Hercegovina", DateOnly.Parse(start, CultureInfo.InvariantCulture), 2, 2, [], Now), default);

        var dashboard = await GetAsync();

        Assert.Equal((daysUntilStart, currentDay), (dashboard.DaysUntilStart, dashboard.CurrentDay));
    }

    [Fact]
    public async Task A_trip_deleted_while_the_answer_is_put_together_makes_way_for_the_next_one()
    {
        var deleted = await PlanAsync("Deleted", startsIn: 3);
        var next = await PlanAsync("Next", startsIn: 10);
        trips.AfterNextList = () => trips.DeleteAsync(deleted, UserId, default);

        var dashboard = await GetAsync();

        Assert.Equal((next, 10), (dashboard.Trip?.Id, dashboard.DaysUntilStart));
        Assert.Equal([next], dashboard.Trips.Select(trip => trip.TripId));
    }

    [Fact]
    public async Task Totals_add_up_the_users_trips_with_and_without_a_plan()
    {
        var planned = await PlanAsync("Planned", startsIn: 3);
        await budgets.SetPlanAsync(UserId, planned, new SetBudgetRequest(800m), default);
        await budgets.AddExpenseAsync(UserId, planned, new ExpenseRequest("food", 112.40m, null), default);
        var over = await PlanAsync("Over, without a plan", startsIn: -30);
        await budgets.AddExpenseAsync(UserId, over, new ExpenseRequest("transport", 60.05m, null), default);
        var foreign = await PlanAsync("Foreign", startsIn: 1, userId: OtherUserId);
        await budgets.AddExpenseAsync(OtherUserId, foreign, new ExpenseRequest("food", 500m, null), default);

        var dashboard = await GetAsync();

        Assert.Equal(new DashboardTotalsResponse(172.45m, 800m), dashboard.Totals);
        Assert.Equal(planned, dashboard.Trip?.Id);
        Assert.Equal([(planned, 112.40m), (over, 60.05m)],
            dashboard.Trips.OrderByDescending(trip => trip.TotalKm).Select(trip => (trip.TripId, trip.TotalKm)));
    }

    [Fact]
    public async Task Saved_places_are_the_users_own_newest_first()
    {
        Guid[] targets = [Guid.NewGuid(), Guid.NewGuid()];
        foreach (var target in targets)
        {
            savedPlaces.Targets.Add(target, new SavedTarget());
            await savedPlaces.AddAsync(new SavedPlace(UserId, target, null), default);
        }
        await savedPlaces.AddAsync(new SavedPlace(OtherUserId, targets[0], null), default);

        Assert.Equal([targets[1], targets[0]], (await GetAsync()).Saved.Select(saved => saved.DestinationId!.Value));
    }

    private Task<DashboardResponse> GetAsync() => service.GetAsync(UserId, default);

    /// <summary>Changed a day ago unless told otherwise, so that a test can make another trip the newest one.</summary>
    private async Task<Guid> PlanAsync(string title, int? startsIn, int dayCount = 3, DateTimeOffset? updated = null, Guid? userId = null)
    {
        DateOnly? start = startsIn is { } days ? Today.AddDays(days) : null;
        var trip = Trip.Plan(userId ?? UserId, title, start, dayCount, 2, [], updated ?? Now.AddDays(-1));
        await trips.AddAsync(trip, default);
        return trip.Id;
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset UtcNow { get; set; } = Now;
        public override DateTimeOffset GetUtcNow() => UtcNow;
    }
}
