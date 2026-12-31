using Microsoft.EntityFrameworkCore;
using Npgsql;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Services;
using TravelPlanner.Infrastructure.Repositories;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

public sealed class ExpenseRepositoryTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 26, 10, 0, 0, TimeSpan.Zero);

    [PostgisFact]
    public async Task An_added_expense_reads_back_unchanged()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);
        var added = await AddExpenseAsync(trip, 12.40m, ExpenseCategory.Food, "Ćevapi", dayNumber: 2);

        await using (var readContext = CreateContext())
        {
            var saved = await new ExpenseRepository(readContext).GetTripAsync(trip.Id, user.Id, default);

            var expense = Assert.Single(saved!.Expenses);
            Assert.Equal(
                (added.Id, trip.Id, ExpenseCategory.Food, 12.40m, "Ćevapi", 2, Now),
                (expense.Id, expense.TripId, expense.Category, expense.AmountKM, expense.Description, expense.TripDay?.DayNumber, expense.CreatedAt));
            Assert.Empty(readContext.ChangeTracker.Entries());
        }
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task Totals_are_exact_and_cover_only_the_users_trips()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var other = await AddUserAsync(context);
        var older = await AddTripAsync(context, user.Id, "Older", Now, plannedKm: 800m);
        var newer = await AddTripAsync(context, user.Id, "Newer", Now.AddHours(1));
        var foreign = await AddTripAsync(context, other.Id);
        await AddExpenseAsync(older, 0.10m, ExpenseCategory.Food);
        await AddExpenseAsync(older, 0.20m, ExpenseCategory.Food);
        await AddExpenseAsync(older, 5m, ExpenseCategory.Transport);
        await AddExpenseAsync(foreign, 99m);

        var totals = await ServeAsync(budgets => budgets.ListAsync(user.Id, default));

        Assert.Equal(
            [("Newer", newer.Id, null, 0m), ("Older", older.Id, 800m, 5.30m)],
            totals.Select(trip => (trip.Title, trip.TripId, trip.PlannedKm, trip.TotalKm)));
        Assert.Equal([0m, 0.30m, 5m, 0m, 0m], totals[1].ByCategory.Select(category => category.AmountKm));
        Assert.Equal((older.StartDate, older.EndDate, 3, Now), (totals[1].StartDate, totals[1].EndDate, totals[1].DayCount, totals[1].UpdatedAt));
        await DeleteUserAsync(context, user.Id, other.Id);
    }

    [PostgisFact]
    public async Task The_list_asks_as_many_queries_for_three_trips_as_for_one()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var mostar = await SeededDestinationIdAsync(context, "mostar");
        var queries = new List<int>();
        for (var trips = 1; trips <= 3; trips++)
        {
            await AddExpenseAsync(await AddTripAsync(context, user.Id, destinations: [mostar]), 10m);
            var commands = new ReadCommands();
            Assert.Equal(trips, (await ServeAsync(budgets => budgets.ListAsync(user.Id, default), watch: commands)).Count);
            queries.Add(commands.Sql.Count);
        }

        Assert.All(queries, count => Assert.Equal(queries[0], count));
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task The_first_destination_is_the_one_that_the_trip_itself_shows_first()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        Guid[] seeded = [await SeededDestinationIdAsync(context, "sarajevo"), await SeededDestinationIdAsync(context, "mostar")];
        // The larger id first, so that the order of ids alone cannot pass.
        Guid[] destinations = [.. seeded.OrderDescending()];
        var trip = await AddTripAsync(context, user.Id, destinations: destinations);

        await IsFirstAsync(destinations[0]);
        // Two destinations added at the same moment share a position until the next change.
        await context.Database.ExecuteSqlInterpolatedAsync($"UPDATE \"TripDestination\" SET \"Position\" = 0 WHERE \"TripId\" = {trip.Id}");
        await IsFirstAsync(destinations[1]);
        await DeleteUserAsync(context, user.Id);

        async Task IsFirstAsync(Guid expected)
        {
            await using var readContext = CreateContext();
            var shown = await new TripService(new TripRepository(readContext), TimeProvider.System).GetAsync(user.Id, trip.Id, default);
            var opened = await ServeAsync(budgets => budgets.GetAsync(user.Id, trip.Id, default));
            var listed = Assert.Single(await ServeAsync(budgets => budgets.ListAsync(user.Id, default)));
            Assert.Equal([expected, expected, expected], [shown!.Destinations[0].Id, opened!.Destination?.Id, listed.Destination?.Id]);
        }
    }

    [PostgisFact]
    public async Task Another_users_expense_cannot_be_read_counted_changed_or_deleted()
    {
        await using var context = CreateContext();
        var owner = await AddUserAsync(context);
        var stranger = await AddUserAsync(context);
        var trip = await AddTripAsync(context, owner.Id);
        var expense = await AddExpenseAsync(trip, 10m);
        var repository = new ExpenseRepository(context);

        Assert.Null(await repository.GetTripAsync(trip.Id, stranger.Id, default));
        Assert.Null(await repository.CountAsync(trip.Id, stranger.Id, default));
        Assert.Null(await repository.FindForUpdateAsync(trip.Id, expense.Id, stranger.Id, default));
        Assert.False(await repository.DeleteAsync(trip.Id, expense.Id, stranger.Id, default));

        Assert.Equal(1, await repository.CountAsync(trip.Id, owner.Id, default));
        await DeleteUserAsync(context, owner.Id, stranger.Id);
    }

    [PostgisFact]
    public async Task An_expense_is_found_only_through_its_own_trip()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);
        var otherTrip = await AddTripAsync(context, user.Id);
        var expense = await AddExpenseAsync(trip, 10m);
        var repository = new ExpenseRepository(context);

        Assert.Null(await repository.FindForUpdateAsync(otherTrip.Id, expense.Id, user.Id, default));
        Assert.False(await repository.DeleteAsync(otherTrip.Id, expense.Id, user.Id, default));
        Assert.Equal(0, await repository.CountAsync(otherTrip.Id, user.Id, default));

        Assert.True(await repository.DeleteAsync(trip.Id, expense.Id, user.Id, default));
        Assert.False(await repository.DeleteAsync(trip.Id, expense.Id, user.Id, default));
        Assert.Equal(0, await repository.CountAsync(trip.Id, user.Id, default));
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task A_day_is_found_only_on_the_users_own_trip()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var stranger = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);
        var repository = new ExpenseRepository(context);

        Assert.Equal(trip.FindDay(3)!.Id, await repository.FindDayIdAsync(trip.Id, 3, user.Id, default));
        Assert.Null(await repository.FindDayIdAsync(trip.Id, 4, user.Id, default));
        Assert.Null(await repository.FindDayIdAsync(trip.Id, 3, stranger.Id, default));
        await DeleteUserAsync(context, user.Id, stranger.Id);
    }

    [PostgisFact]
    public async Task A_shorter_trip_keeps_its_money_and_a_longer_one_does_not_bring_the_day_back()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);
        await AddExpenseAsync(trip, 10m, dayNumber: 3);
        await AddExpenseAsync(trip, 5m, dayNumber: 1);

        foreach (var dayCount in new[] { 2, 3 })
        {
            await RescheduleAsync(trip, dayCount);
            var budget = await ServeAsync(budgets => budgets.GetAsync(user.Id, trip.Id, default));
            Assert.Equal((15m, dayCount), (budget!.TotalKm, budget.DayCount));
            Assert.Equal([(5m, 1), (10m, null)], budget.Expenses.OrderBy(expense => expense.AmountKm).Select(expense => (expense.AmountKm, expense.DayNumber)));
        }
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task A_day_that_disappears_during_a_change_is_told_from_a_trip_that_does()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);
        var kept = await AddExpenseAsync(trip, 10m);
        ExpenseRequest onLastDay = new("food", 11m, null, DayNumber: 3);

        await Assert.ThrowsAsync<UnknownTripDayException>(() => ServeAsync(
            budgets => budgets.AddExpenseAsync(user.Id, trip.Id, onLastDay, default), beforeSave: () => RescheduleAsync(trip, 2)));
        await RescheduleAsync(trip, 3);
        await Assert.ThrowsAsync<UnknownTripDayException>(() => ServeAsync(
            budgets => budgets.UpdateExpenseAsync(user.Id, trip.Id, kept.Id, onLastDay, default), beforeSave: () => RescheduleAsync(trip, 2)));
        var budget = await ServeAsync(budgets => budgets.GetAsync(user.Id, trip.Id, default));
        Assert.Equal((10m, null), (budget!.TotalKm, Assert.Single(budget.Expenses).DayNumber));

        await RescheduleAsync(trip, 3);
        Assert.Null(await ServeAsync(
            budgets => budgets.AddExpenseAsync(user.Id, trip.Id, onLastDay, default),
            beforeSave: () => new TripRepository(context).DeleteAsync(trip.Id, user.Id, default)));
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task A_change_is_saved()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);
        var added = await AddExpenseAsync(trip, 10m, ExpenseCategory.Food, "Ručak", dayNumber: 1);

        await using (var updateContext = CreateContext())
        {
            var repository = new ExpenseRepository(updateContext);
            var expense = await repository.FindForUpdateAsync(trip.Id, added.Id, user.Id, default);
            expense!.Update(ExpenseCategory.Transport, 24.50m, description: null, trip.FindDay(2)!.Id);
            Assert.True(await repository.SaveChangesAsync(default));
        }

        var saved = Assert.Single((await new ExpenseRepository(context).GetTripAsync(trip.Id, user.Id, default))!.Expenses);
        Assert.Equal((ExpenseCategory.Transport, 24.50m, null, 2), (saved.Category, saved.AmountKM, saved.Description, saved.TripDay?.DayNumber));
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task Losing_to_a_delete_is_reported_and_not_thrown()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);
        var expense = await AddExpenseAsync(trip, 10m);

        await using (var updateContext = CreateContext())
        {
            var repository = new ExpenseRepository(updateContext);
            var tracked = await repository.FindForUpdateAsync(trip.Id, expense.Id, user.Id, default);
            tracked!.Update(ExpenseCategory.Food, 11m, description: null, tripDayId: null);
            await context.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM \"Expense\" WHERE \"Id\" = {expense.Id}");
            Assert.False(await repository.SaveChangesAsync(default));
        }

        await context.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM \"Trip\" WHERE \"Id\" = {trip.Id}");
        await using (var addContext = CreateContext())
            Assert.False(await new ExpenseRepository(addContext).AddAsync(Expense.Create(trip.Id, ExpenseCategory.Food, 5m, null, Now), default));
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task The_service_answers_each_change_with_what_the_database_holds()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);

        await ServeAsync(budgets => budgets.SetPlanAsync(user.Id, trip.Id, new(800m), default));
        await ServeAsync(budgets => budgets.AddExpenseAsync(user.Id, trip.Id, new("food", 0.10m, null), default));
        var added = await ServeAsync(budgets => budgets.AddExpenseAsync(user.Id, trip.Id, new("food", 0.20m, "Kafa"), default));
        Assert.Equal((800m, 0.30m, 2), (added!.PlannedKm, added.TotalKm, added.Expenses.Count));

        var coffee = added.Expenses.Single(expense => expense.Description == "Kafa").Id;
        var changed = await ServeAsync(budgets => budgets.UpdateExpenseAsync(user.Id, trip.Id, coffee, new("other", 2m, null), default));
        Assert.Equal(2.10m, changed!.TotalKm);
        var removed = await ServeAsync(budgets => budgets.RemoveExpenseAsync(user.Id, trip.Id, coffee, default));
        Assert.Equal((0.10m, 1), (removed!.TotalKm, removed.Expenses.Count));

        // The trip is deleted in another tab after this request has read it.
        Assert.Null(await ServeAsync(
            budgets => budgets.SetPlanAsync(user.Id, trip.Id, new(900m), default),
            beforeSave: () => new TripRepository(context).DeleteAsync(trip.Id, user.Id, default)));
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task Database_rejects_amounts_and_categories_the_domain_would_not_make()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);
        Task<int> Insert(string category, decimal amount) => context.Database.ExecuteSqlInterpolatedAsync(
            $"INSERT INTO \"Expense\" (\"Id\", \"TripId\", \"Category\", \"AmountKM\") VALUES ({Guid.NewGuid()}, {trip.Id}, {category}, {amount})");
        Task<int> Plan(decimal amount) => context.Database.ExecuteSqlInterpolatedAsync(
            $"UPDATE \"Trip\" SET \"PlannedBudgetKM\" = {amount} WHERE \"Id\" = {trip.Id}");

        foreach (var category in ExpenseCategories.All)
            await Insert(ExpenseCategories.NameOf(category), 100_000m);
        await Plan(1_000_000m);

        await AssertCheckViolationAsync("CK_Expense_Category", () => Insert("taxi", 10m));
        await AssertCheckViolationAsync("CK_Expense_Amount", () => Insert("food", 0m));
        await AssertCheckViolationAsync("CK_Expense_Amount", () => Insert("food", 100_000.01m));
        await AssertCheckViolationAsync("CK_Trip_PlannedBudget", () => Plan(0m));
        await AssertCheckViolationAsync("CK_Trip_PlannedBudget", () => Plan(1_000_000.01m));
        await DeleteUserAsync(context, user.Id);
    }

    private static async Task<Trip> AddTripAsync(
        ApplicationDbContext context, Guid userId, string title = "Trip", DateTimeOffset? now = null, decimal? plannedKm = null, Guid[]? destinations = null)
    {
        var trip = Trip.Plan(userId, title, new DateOnly(2027, 5, 12), 3, 2, destinations ?? [], now ?? Now);
        if (plannedKm is not null)
            trip.SetPlannedBudget(plannedKm, now ?? Now);
        await new TripRepository(context).AddAsync(trip, default);
        return trip;
    }

    /// <summary>One request that adds an expense, in a context of its own.</summary>
    private static async Task<Expense> AddExpenseAsync(
        Trip trip, decimal amountKm, ExpenseCategory category = ExpenseCategory.Other, string? description = null, int? dayNumber = null)
    {
        await using var context = CreateContext();
        var expense = Expense.Create(trip.Id, category, amountKm, description, Now, dayNumber is { } number ? trip.FindDay(number)!.Id : null);
        Assert.True(await new ExpenseRepository(context).AddAsync(expense, default));
        return expense;
    }

    /// <summary>Another request that makes the trip shorter or longer.</summary>
    private static async Task RescheduleAsync(Trip trip, int dayCount)
    {
        await using var context = CreateContext();
        var repository = new TripRepository(context);
        (await repository.FindForUpdateAsync(trip.Id, trip.UserId, default))!.Reschedule(trip.StartDate, dayCount, removePlannedDays: true, Now);
        await repository.SaveChangesAsync(default);
    }

    private static async Task AssertCheckViolationAsync(string constraint, Func<Task> write)
    {
        var exception = await Assert.ThrowsAsync<PostgresException>(write);
        Assert.Equal((PostgresErrorCodes.CheckViolation, constraint), (exception.SqlState, exception.ConstraintName));
    }

    /// <summary>One request, from the service down to the database. <paramref name="beforeSave"/> runs between its read and its write.</summary>
    private static async Task<T> ServeAsync<T>(Func<BudgetService, Task<T>> request, Func<Task>? beforeSave = null, ReadCommands? watch = null)
    {
        await using var context = CreateContext(watch);
        if (beforeSave is not null)
            context.SavingChanges += (_, _) => beforeSave().GetAwaiter().GetResult();
        return await request(new BudgetService(new ExpenseRepository(context), new TripRepository(context), TimeProvider.System));
    }

    private static ApplicationDbContext CreateContext(ReadCommands? watch = null) => new(new DbContextOptionsBuilder<ApplicationDbContext>()
        .UseNpgsql(Environment.GetEnvironmentVariable("TEST_POSTGIS_CONNECTION"), options => options.UseNetTopologySuite())
        .AddInterceptors(watch is null ? [] : [watch]).Options);

    private static Task<Guid> SeededDestinationIdAsync(ApplicationDbContext context, string slug) =>
        context.Destinations.Where(destination => destination.Slug == slug).Select(destination => destination.Id).SingleAsync();

    private static async Task<User> AddUserAsync(ApplicationDbContext context)
    {
        var user = new User { Id = Guid.NewGuid(), Email = $"expense-{Guid.NewGuid():N}@example.test", PasswordHash = "hash", DisplayName = "Expense test" };
        context.Users.Add(user);
        await context.SaveChangesAsync();
        return user;
    }

    private static async Task DeleteUserAsync(ApplicationDbContext context, params Guid[] userIds)
    {
        foreach (var userId in userIds)
            await context.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM \"User\" WHERE \"Id\" = {userId}");
    }
}
