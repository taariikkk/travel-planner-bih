using TravelPlanner.Api.Domain.Entities;
using Xunit;

namespace TravelPlanner.Api.Tests.Domain;

public sealed class TripTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 10, 0, 0, TimeSpan.Zero);
    private static readonly Guid UserId = Guid.NewGuid();

    public static TheoryData<string> InvalidTitles => new() { "", "   ", new string('a', 101) };

    public static TheoryData<decimal> InvalidPlannedBudgets => new() { 0m, -5m, 1_000_000.01m, 99.999m };

    public static TheoryData<Guid[]> InvalidDestinationLists
    {
        get
        {
            var duplicate = Guid.NewGuid();
            return new()
            {
                new[] { duplicate, Guid.NewGuid(), duplicate },
                Enumerable.Range(0, 11).Select(_ => Guid.NewGuid()).ToArray(),
            };
        }
    }

    [Fact]
    public void Plan_with_a_start_date_creates_numbered_dated_days()
    {
        var trip = PlanTrip(new DateOnly(2027, 5, 12), dayCount: 3);

        Assert.NotEqual(Guid.Empty, trip.Id);
        Assert.Equal(UserId, trip.UserId);
        Assert.Equal(3, trip.DayCount);
        Assert.Equal([1, 2, 3], trip.Days.Select(day => day.DayNumber));
        Assert.Equal([new DateOnly(2027, 5, 12), new DateOnly(2027, 5, 13), new DateOnly(2027, 5, 14)], trip.Days.Select(day => day.Date));
        Assert.Equal(new DateOnly(2027, 5, 12), trip.StartDate);
        Assert.Equal(new DateOnly(2027, 5, 14), trip.EndDate);
        Assert.All(trip.Days, day => Assert.Equal(trip.Id, day.TripId));
        Assert.Equal(3, trip.Days.Select(day => day.Id).Where(id => id != Guid.Empty).Distinct().Count());
        Assert.Equal(Now, trip.CreatedAt);
        Assert.Equal(Now, trip.UpdatedAt);
    }

    [Fact]
    public void Plan_without_dates_creates_undated_days()
    {
        var trip = PlanTrip(startDate: null, dayCount: 4);

        Assert.Null(trip.StartDate);
        Assert.Null(trip.EndDate);
        Assert.Equal(4, trip.Days.Count);
        Assert.Equal([1, 2, 3, 4], trip.Days.Select(day => day.DayNumber));
        Assert.All(trip.Days, day => Assert.Null(day.Date));
    }

    [Fact]
    public void Plan_keeps_destinations_in_the_given_order()
    {
        Guid first = Guid.NewGuid(), second = Guid.NewGuid(), third = Guid.NewGuid();

        var trip = PlanTrip(destinationIds: [first, second, third]);

        Assert.Equal(
            [(first, 0), (second, 1), (third, 2)],
            trip.Destinations.OrderBy(link => link.Position).Select(link => (link.DestinationId, link.Position)));
        Assert.All(trip.Destinations, link => Assert.Equal(trip.Id, link.TripId));
    }

    [Fact]
    public void Plan_trims_the_title()
    {
        Assert.Equal("Hercegovina", Trip.Plan(UserId, "  Hercegovina  ", null, 3, 2, [], Now).Title);
        Assert.Equal(new string('a', 100), Trip.Plan(UserId, $" {new string('a', 100)} ", null, 3, 2, [], Now).Title);
    }

    [Fact]
    public void Plan_accepts_the_limits()
    {
        var destinationIds = Enumerable.Range(0, 10).Select(_ => Guid.NewGuid()).ToArray();

        var longest = Trip.Plan(UserId, "Trip", null, 30, 20, destinationIds, Now);
        var shortest = Trip.Plan(UserId, "T", null, 1, 1, [], Now);

        Assert.Equal(30, longest.Days.Count);
        Assert.Equal(20, longest.Travelers);
        Assert.Equal(10, longest.Destinations.Count);
        Assert.Single(shortest.Days);
        Assert.Equal(1, shortest.Travelers);
    }

    [Theory]
    [MemberData(nameof(InvalidTitles))]
    public void Plan_rejects_an_empty_or_too_long_title(string title) =>
        Assert.Throws<ArgumentException>(() => Trip.Plan(UserId, title, null, 3, 2, [], Now));

    [Theory]
    [InlineData(0, 2)]
    [InlineData(31, 2)]
    [InlineData(3, 0)]
    [InlineData(3, 21)]
    public void Plan_rejects_day_and_traveler_counts_out_of_range(int dayCount, int travelers) =>
        Assert.Throws<ArgumentOutOfRangeException>(() => Trip.Plan(UserId, "Trip", null, dayCount, travelers, [], Now));

    [Theory]
    [MemberData(nameof(InvalidDestinationLists))]
    public void Plan_rejects_duplicate_or_too_many_destinations(Guid[] destinationIds) =>
        Assert.Throws<ArgumentException>(() => Trip.Plan(UserId, "Trip", null, 3, 2, destinationIds, Now));

    [Fact]
    public void UpdateDetails_trims_the_title_and_guards_like_plan()
    {
        var trip = PlanTrip();

        trip.UpdateDetails("  Mostar i okolina ", 5, Now);

        Assert.Equal("Mostar i okolina", trip.Title);
        Assert.Equal(5, trip.Travelers);
        Assert.Throws<ArgumentException>(() => trip.UpdateDetails("  ", 5, Now));
        Assert.Throws<ArgumentException>(() => trip.UpdateDetails(new string('a', 101), 5, Now));
        Assert.Throws<ArgumentOutOfRangeException>(() => trip.UpdateDetails("Trip", 0, Now));
        Assert.Throws<ArgumentOutOfRangeException>(() => trip.UpdateDetails("Trip", 21, Now));
        Assert.Equal("Mostar i okolina", trip.Title);
        Assert.Equal(5, trip.Travelers);
    }

    [Fact]
    public void Moving_the_start_date_shifts_dates_and_keeps_items_on_their_day()
    {
        var trip = PlanTrip(new DateOnly(2027, 5, 12), dayCount: 3);
        var item = AddItem(trip, dayNumber: 2);

        trip.Reschedule(new DateOnly(2027, 6, 1), 3, removePlannedDays: false, Now);

        var day = Assert.Single(trip.Days, day => day.ItineraryItems.Contains(item));
        Assert.Equal(2, day.DayNumber);
        Assert.Equal(new DateOnly(2027, 6, 2), day.Date);
        Assert.Equal(new DateOnly(2027, 6, 1), trip.StartDate);
        Assert.Equal(new DateOnly(2027, 6, 3), trip.EndDate);
    }

    [Fact]
    public void Extending_appends_days_at_the_end()
    {
        var trip = PlanTrip(new DateOnly(2027, 5, 12), dayCount: 2);
        var original = trip.Days.ToArray();

        trip.Reschedule(new DateOnly(2027, 5, 12), 4, removePlannedDays: false, Now);

        Assert.Equal(4, trip.DayCount);
        Assert.Equal([1, 2, 3, 4], trip.Days.Select(day => day.DayNumber));
        Assert.Equal(
            [new DateOnly(2027, 5, 12), new DateOnly(2027, 5, 13), new DateOnly(2027, 5, 14), new DateOnly(2027, 5, 15)],
            trip.Days.Select(day => day.Date));
        Assert.Equal(new DateOnly(2027, 5, 15), trip.EndDate);
        Assert.Same(original[0], trip.Days[0]);
        Assert.Same(original[1], trip.Days[1]);
        Assert.All(trip.Days, day => Assert.Equal(trip.Id, day.TripId));
        Assert.Equal(4, trip.Days.Select(day => day.Id).Distinct().Count());
    }

    [Fact]
    public void Shortening_removes_empty_days_from_the_end()
    {
        var trip = PlanTrip(startDate: null, dayCount: 4);
        var kept = trip.Days.Take(2).ToArray();

        trip.Reschedule(null, 2, removePlannedDays: false, Now);

        Assert.Equal(2, trip.DayCount);
        Assert.Equal([1, 2], trip.Days.Select(day => day.DayNumber));
        Assert.Same(kept[0], trip.Days[0]);
        Assert.Same(kept[1], trip.Days[1]);
    }

    [Fact]
    public void Shortening_over_planned_items_throws_unless_allowed()
    {
        var trip = PlanTrip(startDate: null, dayCount: 2);
        AddItem(trip, dayNumber: 1);
        AddItem(trip, dayNumber: 2);
        AddItem(trip, dayNumber: 2);

        Assert.Equal(2, trip.PlannedItemsBeyond(1));
        Assert.Equal(0, trip.PlannedItemsBeyond(2));
        Assert.Throws<InvalidOperationException>(() => trip.Reschedule(null, 1, removePlannedDays: false, Now));
        Assert.Equal(2, trip.DayCount);
        Assert.Equal(2, trip.Days.Count);

        trip.Reschedule(null, 1, removePlannedDays: true, Now);

        var day = Assert.Single(trip.Days);
        Assert.Equal(1, day.DayNumber);
        Assert.Single(day.ItineraryItems);
        Assert.Equal(1, trip.DayCount);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(31)]
    public void Reschedule_rejects_a_day_count_out_of_range(int dayCount)
    {
        var trip = PlanTrip(dayCount: 3);

        Assert.Throws<ArgumentOutOfRangeException>(() => trip.Reschedule(null, dayCount, removePlannedDays: true, Now));
        Assert.Equal(3, trip.Days.Count);
    }

    [Fact]
    public void Removing_dates_keeps_days_and_items()
    {
        var trip = PlanTrip(new DateOnly(2027, 5, 12), dayCount: 3);
        var item = AddItem(trip, dayNumber: 3);

        trip.Reschedule(null, 3, removePlannedDays: false, Now);

        Assert.Null(trip.StartDate);
        Assert.Null(trip.EndDate);
        Assert.All(trip.Days, day => Assert.Null(day.Date));
        Assert.Contains(item, trip.Days.Single(day => day.DayNumber == 3).ItineraryItems);

        trip.Reschedule(new DateOnly(2027, 8, 1), 3, removePlannedDays: false, Now);

        var third = trip.Days.Single(day => day.DayNumber == 3);
        Assert.Contains(item, third.ItineraryItems);
        Assert.Equal(new DateOnly(2027, 8, 3), third.Date);
        Assert.Equal(new DateOnly(2027, 8, 3), trip.EndDate);
    }

    [Fact]
    public void SetDestinations_reorders_without_replacing_kept_links()
    {
        Guid first = Guid.NewGuid(), second = Guid.NewGuid(), removed = Guid.NewGuid(), added = Guid.NewGuid();
        var trip = PlanTrip(destinationIds: [first, second, removed]);
        var kept = trip.Destinations.Single(link => link.DestinationId == second);

        trip.SetDestinations([second, added, first], Now);

        Assert.Equal(
            [(second, 0), (added, 1), (first, 2)],
            trip.Destinations.OrderBy(link => link.Position).Select(link => (link.DestinationId, link.Position)));
        Assert.Same(kept, trip.Destinations.Single(link => link.DestinationId == second));
        Assert.All(trip.Destinations, link => Assert.Equal(trip.Id, link.TripId));
    }

    [Theory]
    [MemberData(nameof(InvalidDestinationLists))]
    public void SetDestinations_rejects_duplicate_or_too_many_destinations(Guid[] destinationIds)
    {
        var kept = Guid.NewGuid();
        var trip = PlanTrip(destinationIds: [kept]);

        Assert.Throws<ArgumentException>(() => trip.SetDestinations(destinationIds, Now));
        Assert.Equal(kept, Assert.Single(trip.Destinations).DestinationId);
    }

    [Fact]
    public void AddDestination_is_idempotent_and_respects_the_limit()
    {
        var existing = Enumerable.Range(0, 9).Select(_ => Guid.NewGuid()).ToArray();
        var trip = PlanTrip(destinationIds: existing);
        var tenth = Guid.NewGuid();

        Assert.True(trip.AddDestination(tenth, Now));
        Assert.False(trip.AddDestination(tenth, Now));
        Assert.False(trip.AddDestination(existing[0], Now));

        Assert.Equal(10, trip.Destinations.Count);
        Assert.Equal(9, trip.Destinations.Single(link => link.DestinationId == tenth).Position);
        Assert.Throws<InvalidOperationException>(() => trip.AddDestination(Guid.NewGuid(), Now));
        Assert.Equal(10, trip.Destinations.Count);
    }

    [Fact]
    public void Every_change_moves_UpdatedAt()
    {
        var trip = PlanTrip(dayCount: 2);
        var destination = Guid.NewGuid();

        trip.UpdateDetails("Trip", 3, Now.AddHours(1));
        Assert.Equal(Now.AddHours(1), trip.UpdatedAt);

        trip.Reschedule(null, 3, removePlannedDays: false, Now.AddHours(2));
        Assert.Equal(Now.AddHours(2), trip.UpdatedAt);

        trip.SetDestinations([destination], Now.AddHours(3));
        Assert.Equal(Now.AddHours(3), trip.UpdatedAt);

        trip.AddDestination(Guid.NewGuid(), Now.AddHours(4));
        Assert.Equal(Now.AddHours(4), trip.UpdatedAt);

        trip.AddDestination(destination, Now.AddHours(5));
        Assert.Equal(Now.AddHours(4), trip.UpdatedAt);
        Assert.Equal(Now, trip.CreatedAt);
    }

    [Fact]
    public void SetPlannedBudget_sets_and_removes_the_amount()
    {
        var trip = PlanTrip();
        Assert.Null(trip.PlannedBudgetKM);

        trip.SetPlannedBudget(800m, Now.AddHours(1));
        Assert.Equal((800m, Now.AddHours(1)), (trip.PlannedBudgetKM, trip.UpdatedAt));

        trip.SetPlannedBudget(null, Now.AddHours(2));
        Assert.Equal((null, Now.AddHours(2)), (trip.PlannedBudgetKM, trip.UpdatedAt));
    }

    [Theory]
    [MemberData(nameof(InvalidPlannedBudgets))]
    public void SetPlannedBudget_rejects_an_amount_outside_the_limits(decimal amount)
    {
        var trip = PlanTrip();
        trip.SetPlannedBudget(Trip.MaxPlannedBudgetKm, Now);

        Assert.Throws<ArgumentOutOfRangeException>(() => trip.SetPlannedBudget(amount, Now.AddHours(1)));
        Assert.Equal((1_000_000m, Now), (trip.PlannedBudgetKM, trip.UpdatedAt));
    }

    private static Trip PlanTrip(DateOnly? startDate = null, int dayCount = 3, IReadOnlyList<Guid>? destinationIds = null) =>
        Trip.Plan(UserId, "Hercegovina", startDate, dayCount, 2, destinationIds ?? [], Now);

    private static ItineraryItem AddItem(Trip trip, int dayNumber) =>
        trip.AddItem(dayNumber, Guid.NewGuid(), new ItineraryItemDetails(), position: null, Now);
}
