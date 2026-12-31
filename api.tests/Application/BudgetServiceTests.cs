using System.ComponentModel.DataAnnotations;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Tests.Fakes;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

public sealed class BudgetServiceTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 26, 10, 0, 0, TimeSpan.Zero);
    private static readonly Guid UserId = Guid.NewGuid();
    private static readonly Guid OtherUserId = Guid.NewGuid();
    private const string PhotoUrl = "https://upload.wikimedia.org/a.jpg";

    private readonly InMemoryTripRepository trips = new();
    private readonly InMemoryExpenseRepository expenses;
    private readonly Clock clock = new();
    private readonly BudgetService service;

    public BudgetServiceTests()
    {
        expenses = new InMemoryExpenseRepository(trips);
        service = new BudgetService(expenses, trips, clock);
    }

    // (category, amount, description): each breaks exactly one rule.
    public static TheoryData<string?, decimal?, string?> InvalidExpenses => new()
    {
        { null, 10m, null },
        { "taxi", 10m, null },
        { "Food", 10m, null },
        { "food", null, null },
        { "food", 0m, null },
        { "food", -5m, null },
        { "food", 100_000.01m, null },
        { "food", 12.345m, null },
        { "food", 10m, new string('a', 121) },
    };

    public static TheoryData<decimal> InvalidPlans => new() { 0m, -1m, 1_000_000.01m, 12.345m };

    [Fact]
    public async Task Totals_are_summed_overall_and_for_every_category_in_a_fixed_order()
    {
        var trip = await PlanAsync();
        await AddAsync(trip, "food", 100m);
        await AddAsync(trip, "transport", 60m);
        await AddAsync(trip, "accommodation", 240m);

        var budget = await AddAsync(trip, "food", 12.40m);

        Assert.Equal(412.40m, budget.TotalKm);
        Assert.Equal(
            [new("accommodation", 240m), new("food", 112.40m), new("transport", 60m), new("activities", 0m), new("other", 0m)],
            budget.ByCategory);
        Assert.Equal((trip, "Hercegovina", new DateOnly(2027, 5, 12), new DateOnly(2027, 5, 14), 3, 2, null),
            (budget.TripId, budget.Title, budget.StartDate, budget.EndDate, budget.DayCount, budget.Travelers, budget.PlannedKm));
    }

    [Fact]
    public async Task A_trip_without_expenses_has_a_budget_of_zeros()
    {
        var budget = await service.GetAsync(UserId, await PlanAsync(), default);

        Assert.Equal(0m, budget!.TotalKm);
        Assert.Equal(5, budget.ByCategory.Count);
        Assert.All(budget.ByCategory, category => Assert.Equal(0m, category.AmountKm));
        Assert.Empty(budget.Expenses);
    }

    [Fact]
    public async Task Expenses_are_newest_first_and_keep_one_order_when_added_at_the_same_moment()
    {
        var trip = await PlanAsync();
        await AddAsync(trip, "food", 1m);
        clock.UtcNow = Now.AddMinutes(5);
        await AddAsync(trip, "food", 2m);
        await AddAsync(trip, "food", 3m);

        var shown = (await service.GetAsync(UserId, trip, default))!.Expenses;

        Assert.Equal(1m, shown[2].AmountKm);
        Assert.Equal(shown.Take(2).Select(expense => expense.Id).Order(), shown.Take(2).Select(expense => expense.Id));
        Assert.Equal([Now.AddMinutes(5), Now.AddMinutes(5), Now], shown.Select(expense => expense.CreatedAt));
    }

    [Fact]
    public async Task Update_replaces_the_expense_and_keeps_its_place_in_the_list()
    {
        var trip = await PlanAsync();
        var added = Assert.Single((await AddAsync(trip, "food", 10m, "  Ručak ")).Expenses);
        Assert.Equal("Ručak", added.Description);
        clock.UtcNow = Now.AddHours(1);

        var budget = await service.UpdateExpenseAsync(UserId, trip, added.Id, new("transport", 24m, null), default);

        Assert.Equal(new ExpenseResponse(added.Id, "transport", 24m, null, null, Now), Assert.Single(budget!.Expenses));
        Assert.Equal(24m, budget.TotalKm);
    }

    [Fact]
    public async Task An_expense_stays_on_its_day_until_it_is_moved_or_taken_off()
    {
        var trip = await PlanAsync();
        var added = Assert.Single((await AddAsync(trip, "food", 10m, dayNumber: 2)).Expenses);
        Assert.Equal(2, added.DayNumber);

        var moved = await service.UpdateExpenseAsync(UserId, trip, added.Id, new("food", 10m, null, DayNumber: 3), default);
        Assert.Equal(3, Assert.Single(moved!.Expenses).DayNumber);
        // Left out, like a description that is left out.
        var takenOff = await service.UpdateExpenseAsync(UserId, trip, added.Id, new("food", 10m, null), default);
        Assert.Null(Assert.Single(takenOff!.Expenses).DayNumber);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(0)]
    [InlineData(4)]
    public async Task A_day_that_the_trip_does_not_have_is_refused_and_changes_nothing(int dayNumber)
    {
        var trip = await PlanAsync();
        var kept = Assert.Single((await AddAsync(trip, "food", 10m, "Ručak", dayNumber: 1)).Expenses);
        ExpenseRequest request = new("transport", 24m, null, dayNumber);

        await Assert.ThrowsAsync<UnknownTripDayException>(() => service.AddExpenseAsync(UserId, trip, request, default));
        await Assert.ThrowsAsync<UnknownTripDayException>(() => service.UpdateExpenseAsync(UserId, trip, kept.Id, request, default));

        Assert.Equal(kept, Assert.Single((await service.GetAsync(UserId, trip, default))!.Expenses));
    }

    [Fact]
    public async Task A_full_trip_and_a_missing_expense_are_told_before_a_missing_day()
    {
        var trip = await PlanAsync();
        ExpenseRequest request = new("food", 1m, null, DayNumber: 99);
        await Assert.ThrowsAsync<UnknownExpenseException>(() => service.UpdateExpenseAsync(UserId, trip, Guid.NewGuid(), request, default));

        for (var added = 0; added < Expense.MaxPerTrip; added++)
            await expenses.AddAsync(Expense.Create(trip, ExpenseCategory.Food, 1m, null, Now), default);
        await Assert.ThrowsAsync<ExpenseLimitException>(() => service.AddExpenseAsync(UserId, trip, request, default));
    }

    [Fact]
    public async Task Money_stays_when_a_shorter_trip_drops_its_day()
    {
        var trip = await PlanAsync();
        await AddAsync(trip, "food", 10m, dayNumber: 3);
        await AddAsync(trip, "food", 5m, dayNumber: 1);

        Reschedule(trip, dayCount: 2);
        var shorter = await service.GetAsync(UserId, trip, default);
        Assert.Equal(15m, shorter!.TotalKm);
        Assert.Equal([(5m, 1), (10m, null)], shorter.Expenses.OrderBy(expense => expense.AmountKm).Select(expense => (expense.AmountKm, expense.DayNumber)));
    }

    [Fact]
    public async Task Remove_takes_the_expense_out_of_the_total()
    {
        var trip = await PlanAsync();
        var removed = Assert.Single((await AddAsync(trip, "food", 10m)).Expenses);
        await AddAsync(trip, "food", 5m);

        var budget = await service.RemoveExpenseAsync(UserId, trip, removed.Id, default);

        Assert.Equal((5m, 1), (budget!.TotalKm, budget.Expenses.Count));
    }

    [Theory]
    [MemberData(nameof(InvalidExpenses))]
    public async Task Invalid_expenses_are_refused_with_a_message_and_change_nothing(string? category, decimal? amount, string? description)
    {
        var trip = await PlanAsync();
        var kept = Assert.Single((await AddAsync(trip, "food", 10m, "Ručak")).Expenses);
        var request = new ExpenseRequest(category, amount, description);

        var added = await Assert.ThrowsAsync<ValidationException>(() => service.AddExpenseAsync(UserId, trip, request, default));
        await Assert.ThrowsAsync<ValidationException>(() => service.UpdateExpenseAsync(UserId, trip, kept.Id, request, default));

        Assert.NotEmpty(added.Message);
        Assert.Equal(kept, Assert.Single((await service.GetAsync(UserId, trip, default))!.Expenses));
    }

    [Fact]
    public async Task A_full_trip_takes_no_more_expenses_but_the_old_ones_can_change()
    {
        var trip = await PlanAsync();
        for (var added = 0; added < Expense.MaxPerTrip; added++)
            await expenses.AddAsync(Expense.Create(trip, ExpenseCategory.Food, 1m, null, Now), default);
        var existing = trips.Stored(trip).Expenses[0].Id;

        await Assert.ThrowsAsync<ExpenseLimitException>(() => AddAsync(trip, "food", 1m));
        var budget = await service.UpdateExpenseAsync(UserId, trip, existing, new("food", 2m, null), default);

        Assert.Equal((500, 501m), (budget!.Expenses.Count, budget.TotalKm));
    }

    [Fact]
    public async Task An_expense_that_is_not_on_the_trip_is_told_from_a_trip_that_is_not_the_users()
    {
        var trip = await PlanAsync();
        var expense = Assert.Single((await AddAsync(trip, "food", 10m)).Expenses).Id;
        var otherTrip = await PlanAsync();
        ExpenseRequest change = new("food", 11m, null);

        await Assert.ThrowsAsync<UnknownExpenseException>(() => service.UpdateExpenseAsync(UserId, otherTrip, expense, change, default));
        await Assert.ThrowsAsync<UnknownExpenseException>(() => service.RemoveExpenseAsync(UserId, otherTrip, expense, default));

        Assert.Null(await service.GetAsync(OtherUserId, trip, default));
        Assert.Null(await service.SetPlanAsync(OtherUserId, trip, new(5m), default));
        Assert.Null(await service.AddExpenseAsync(OtherUserId, trip, change, default));
        Assert.Null(await service.UpdateExpenseAsync(OtherUserId, trip, expense, change, default));
        Assert.Null(await service.RemoveExpenseAsync(OtherUserId, trip, expense, default));
        Assert.Equal((10m, null), ((await service.GetAsync(UserId, trip, default))!.TotalKm, trips.Stored(trip).PlannedBudgetKM));
    }

    [Fact]
    public async Task Losing_to_a_delete_in_another_tab_is_answered_as_not_found()
    {
        var trip = await PlanAsync();
        var expense = Assert.Single((await AddAsync(trip, "food", 10m)).Expenses).Id;
        ExpenseRequest change = new("food", 11m, null);

        expenses.BeforeNextWrite = () => expenses.DeleteAsync(trip, expense, UserId, default);
        await Assert.ThrowsAsync<UnknownExpenseException>(() => service.UpdateExpenseAsync(UserId, trip, expense, change, default));

        trips.NextSaveLosesTo = () => trips.DeleteAsync(trip, UserId, default);
        Assert.Null(await service.SetPlanAsync(UserId, trip, new(800m), default));

        var second = await PlanAsync();
        expenses.BeforeNextWrite = () => trips.DeleteAsync(second, UserId, default);
        Assert.Null(await service.AddExpenseAsync(UserId, second, change with { DayNumber = 1 }, default));
    }

    [Fact]
    public async Task Losing_to_a_shorter_trip_in_another_tab_is_answered_as_a_missing_day()
    {
        var trip = await PlanAsync();
        var kept = Assert.Single((await AddAsync(trip, "food", 10m)).Expenses);
        ExpenseRequest onLastDay = new("food", 11m, null, DayNumber: 3);

        expenses.BeforeNextWrite = () => { Reschedule(trip, dayCount: 2); return Task.CompletedTask; };
        await Assert.ThrowsAsync<UnknownTripDayException>(() => service.AddExpenseAsync(UserId, trip, onLastDay, default));

        Reschedule(trip, dayCount: 3);
        expenses.BeforeNextWrite = () => { Reschedule(trip, dayCount: 2); return Task.CompletedTask; };
        await Assert.ThrowsAsync<UnknownTripDayException>(() => service.UpdateExpenseAsync(UserId, trip, kept.Id, onLastDay, default));
    }

    [Fact]
    public async Task The_plan_can_be_set_lowered_below_the_spending_and_removed()
    {
        var trip = await PlanAsync();
        await AddAsync(trip, "food", 100m);

        Assert.Equal(800m, (await service.SetPlanAsync(UserId, trip, new(800m), default))!.PlannedKm);
        var lowered = await service.SetPlanAsync(UserId, trip, new(50.50m), default);
        Assert.Equal((50.50m, 100m), (lowered!.PlannedKm, lowered.TotalKm));
        Assert.Null((await service.SetPlanAsync(UserId, trip, new(null), default))!.PlannedKm);
    }

    [Theory]
    [MemberData(nameof(InvalidPlans))]
    public async Task An_invalid_plan_is_refused(decimal amount)
    {
        var trip = await PlanAsync();

        await Assert.ThrowsAsync<ValidationException>(() => service.SetPlanAsync(UserId, trip, new(amount), default));

        Assert.Null(trips.Stored(trip).PlannedBudgetKM);
    }

    [Fact]
    public async Task List_shows_every_trip_of_the_user_and_an_expense_does_not_move_it_up()
    {
        var older = await PlanAsync("Older");
        clock.UtcNow = Now.AddHours(1);
        var newer = await PlanAsync("Newer", Now.AddHours(1));
        await PlanAsync("Foreign", userId: OtherUserId);
        clock.UtcNow = Now.AddHours(2);
        await AddAsync(older, "food", 10m);

        var list = await service.ListAsync(UserId, default);

        Assert.Equal([(newer, 0m), (older, 10m)], list.Select(trip => (trip.TripId, trip.TotalKm)));
    }

    [Fact]
    public async Task The_list_splits_every_total_by_category_as_the_budget_of_the_trip_does()
    {
        var spent = await PlanAsync("Spent");
        await AddAsync(spent, "food", 100m);
        await AddAsync(spent, "transport", 60m);
        await AddAsync(spent, "food", 12.40m);
        await PlanAsync("Empty", Now.AddHours(1));
        var foreign = await PlanAsync("Foreign", userId: OtherUserId);
        await service.AddExpenseAsync(OtherUserId, foreign, new("food", 500m, null), default);

        var list = await service.ListAsync(UserId, default);

        Assert.Equal([("Empty", 2, 0m), ("Spent", 2, 172.40m)], list.Select(trip => (trip.Title, trip.Travelers, trip.TotalKm)));
        Assert.Equal([0m, 0m, 0m, 0m, 0m], list[0].ByCategory.Select(category => category.AmountKm));
        Assert.Equal((await service.GetAsync(UserId, spent, default))!.ByCategory, list[1].ByCategory);
    }

    [Fact]
    public async Task A_budget_carries_the_first_destination_and_a_photo_only_with_its_credit()
    {
        var mostar = AddDestination("mostar", photoAuthor: "Autor");
        var neum = AddDestination("neum", photoAuthor: null);
        var photographed = await PlanAsync("Photographed", destinations: [mostar, neum]);
        var uncredited = await PlanAsync("Uncredited", destinations: [neum, mostar]);
        var nowhere = await PlanAsync("Nowhere");

        var listed = (await service.ListAsync(UserId, default)).ToDictionary(trip => trip.TripId, trip => trip.Destination);

        Assert.Equal((mostar, "mostar", PhotoUrl, "Autor"),
            (listed[photographed]!.Id, listed[photographed]!.Slug, listed[photographed]!.ImageUrl, listed[photographed]!.ImageAttribution?.Author));
        Assert.Equal((neum, null, null), (listed[uncredited]!.Id, listed[uncredited]!.ImageUrl, listed[uncredited]!.ImageAttribution));
        Assert.Null(listed[nowhere]);
        foreach (var trip in new[] { photographed, uncredited, nowhere })
            Assert.Equal(listed[trip], (await service.GetAsync(UserId, trip, default))!.Destination);
    }

    private async Task<Guid> PlanAsync(string title = "Hercegovina", DateTimeOffset? now = null, Guid? userId = null, Guid[]? destinations = null)
    {
        var trip = Trip.Plan(userId ?? UserId, title, new DateOnly(2027, 5, 12), 3, 2, destinations ?? [], now ?? Now);
        await trips.AddAsync(trip, default);
        return trip.Id;
    }

    private Guid AddDestination(string slug, string? photoAuthor)
    {
        var destination = new Destination
        {
            Id = Guid.NewGuid(), Slug = slug, Name = slug, Type = "city", Region = "Federacija BiH", IsDestination = true,
            ImageUrl = PhotoUrl, ImageAuthor = photoAuthor, ImageLicense = "CC BY 4.0", ImageSourceUrl = "https://commons.wikimedia.org/wiki/File:A.jpg",
        };
        trips.Destinations.Add(destination.Id, destination);
        return destination.Id;
    }

    private async Task<TripBudgetResponse> AddAsync(Guid tripId, string category, decimal amount, string? description = null, int? dayNumber = null) =>
        (await service.AddExpenseAsync(UserId, tripId, new(category, amount, description, dayNumber), default))!;

    private void Reschedule(Guid tripId, int dayCount) =>
        trips.Stored(tripId).Reschedule(new DateOnly(2027, 5, 12), dayCount, removePlannedDays: true, Now);

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset UtcNow { get; set; } = Now;
        public override DateTimeOffset GetUtcNow() => UtcNow;
    }
}
