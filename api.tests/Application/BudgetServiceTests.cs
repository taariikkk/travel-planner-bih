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

        Assert.Equal(new ExpenseResponse(added.Id, "transport", 24m, null, Now), Assert.Single(budget!.Expenses));
        Assert.Equal(24m, budget.TotalKm);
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
        Assert.Null(await service.AddExpenseAsync(UserId, second, change, default));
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

    private async Task<Guid> PlanAsync(string title = "Hercegovina", DateTimeOffset? now = null, Guid? userId = null)
    {
        var trip = Trip.Plan(userId ?? UserId, title, new DateOnly(2027, 5, 12), 3, 2, [], now ?? Now);
        await trips.AddAsync(trip, default);
        return trip.Id;
    }

    private async Task<TripBudgetResponse> AddAsync(Guid tripId, string category, decimal amount, string? description = null) =>
        (await service.AddExpenseAsync(UserId, tripId, new(category, amount, description), default))!;

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset UtcNow { get; set; } = Now;
        public override DateTimeOffset GetUtcNow() => UtcNow;
    }
}
