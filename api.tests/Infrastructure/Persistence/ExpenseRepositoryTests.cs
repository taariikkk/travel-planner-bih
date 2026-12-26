using Microsoft.EntityFrameworkCore;
using Npgsql;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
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
        var added = await AddExpenseAsync(trip, 12.40m, ExpenseCategory.Food, "Ćevapi");

        await using (var readContext = CreateContext())
        {
            var saved = await new ExpenseRepository(readContext).GetTripAsync(trip.Id, user.Id, default);

            var expense = Assert.Single(saved!.Expenses);
            Assert.Equal(
                (added.Id, trip.Id, ExpenseCategory.Food, 12.40m, "Ćevapi", Now),
                (expense.Id, expense.TripId, expense.Category, expense.AmountKM, expense.Description, expense.CreatedAt));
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
        await AddExpenseAsync(older, 0.10m);
        await AddExpenseAsync(older, 0.20m);
        await AddExpenseAsync(foreign, 99m);

        var totals = await new ExpenseRepository(context).ListTotalsAsync(user.Id, default);

        Assert.Equal(
            [("Newer", newer.Id, null, 0m), ("Older", older.Id, 800m, 0.30m)],
            totals.Select(trip => (trip.Title, trip.TripId, trip.PlannedKm, trip.TotalKm)));
        Assert.Equal((older.StartDate, older.EndDate, 3, Now), (totals[1].StartDate, totals[1].EndDate, totals[1].DayCount, totals[1].UpdatedAt));
        await DeleteUserAsync(context, user.Id, other.Id);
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
    public async Task A_change_is_saved()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);
        var added = await AddExpenseAsync(trip, 10m, ExpenseCategory.Food, "Ručak");

        await using (var updateContext = CreateContext())
        {
            var repository = new ExpenseRepository(updateContext);
            var expense = await repository.FindForUpdateAsync(trip.Id, added.Id, user.Id, default);
            expense!.Update(ExpenseCategory.Transport, 24.50m, description: null);
            Assert.True(await repository.SaveChangesAsync(default));
        }

        var saved = Assert.Single((await new ExpenseRepository(context).GetTripAsync(trip.Id, user.Id, default))!.Expenses);
        Assert.Equal((ExpenseCategory.Transport, 24.50m, null), (saved.Category, saved.AmountKM, saved.Description));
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
            tracked!.Update(ExpenseCategory.Food, 11m, description: null);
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
        ApplicationDbContext context, Guid userId, string title = "Trip", DateTimeOffset? now = null, decimal? plannedKm = null)
    {
        var trip = Trip.Plan(userId, title, new DateOnly(2027, 5, 12), 3, 2, [], now ?? Now);
        if (plannedKm is not null)
            trip.SetPlannedBudget(plannedKm, now ?? Now);
        await new TripRepository(context).AddAsync(trip, default);
        return trip;
    }

    /// <summary>One request that adds an expense, in a context of its own.</summary>
    private static async Task<Expense> AddExpenseAsync(
        Trip trip, decimal amountKm, ExpenseCategory category = ExpenseCategory.Other, string? description = null)
    {
        await using var context = CreateContext();
        var expense = Expense.Create(trip.Id, category, amountKm, description, Now);
        Assert.True(await new ExpenseRepository(context).AddAsync(expense, default));
        return expense;
    }

    private static async Task AssertCheckViolationAsync(string constraint, Func<Task> write)
    {
        var exception = await Assert.ThrowsAsync<PostgresException>(write);
        Assert.Equal((PostgresErrorCodes.CheckViolation, constraint), (exception.SqlState, exception.ConstraintName));
    }

    /// <summary>One request, from the service down to the database. <paramref name="beforeSave"/> runs between its read and its write.</summary>
    private static async Task<TripBudgetResponse?> ServeAsync(
        Func<BudgetService, Task<TripBudgetResponse?>> request, Func<Task>? beforeSave = null)
    {
        await using var context = CreateContext();
        if (beforeSave is not null)
            context.SavingChanges += (_, _) => beforeSave().GetAwaiter().GetResult();
        return await request(new BudgetService(new ExpenseRepository(context), new TripRepository(context), TimeProvider.System));
    }

    private static ApplicationDbContext CreateContext() => new(new DbContextOptionsBuilder<ApplicationDbContext>()
        .UseNpgsql(Environment.GetEnvironmentVariable("TEST_POSTGIS_CONNECTION"), options => options.UseNetTopologySuite()).Options);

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
