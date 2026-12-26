using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Api.Tests.Fakes;

/// <summary>Keeps expenses on the trips of an <see cref="InMemoryTripRepository"/>, with the ownership rules of ExpenseRepository.</summary>
internal sealed class InMemoryExpenseRepository(InMemoryTripRepository trips) : IExpenseRepository
{
    /// <summary>
    /// Runs just before the next expense is added or saved, as another request would. Deleting the trip or the expense
    /// there makes that write come second.
    /// </summary>
    public Func<Task>? BeforeNextWrite { get; set; }

    public Task<Trip?> GetTripAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        trips.FindForUpdateAsync(tripId, userId, cancellationToken);

    public async Task<IReadOnlyList<TripBudgetSummaryResponse>> ListTotalsAsync(Guid userId, CancellationToken cancellationToken) =>
        (await trips.ListForUserAsync(userId, cancellationToken))
            .Select(trip => new TripBudgetSummaryResponse(
                trip.Id, trip.Title, trip.StartDate, trip.EndDate, trip.DayCount,
                trip.PlannedBudgetKM, trip.Expenses.Sum(expense => expense.AmountKM), trip.UpdatedAt))
            .ToList();

    public async Task<int?> CountAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        (await GetTripAsync(tripId, userId, cancellationToken))?.Expenses.Count;

    public async Task<bool> AddAsync(Expense expense, CancellationToken cancellationToken)
    {
        await RunBeforeWriteAsync();
        if (!trips.Has(expense.TripId))
            return false;
        ExpensesOf(trips.Stored(expense.TripId)).Add(expense);
        return true;
    }

    public async Task<Expense?> FindForUpdateAsync(Guid tripId, Guid expenseId, Guid userId, CancellationToken cancellationToken) =>
        found = (await GetTripAsync(tripId, userId, cancellationToken))?.Expenses.SingleOrDefault(expense => expense.Id == expenseId);

    public async Task<bool> SaveChangesAsync(CancellationToken cancellationToken)
    {
        await RunBeforeWriteAsync();
        return found is not null && trips.Has(found.TripId) && trips.Stored(found.TripId).Expenses.Contains(found);
    }

    public async Task<bool> DeleteAsync(Guid tripId, Guid expenseId, Guid userId, CancellationToken cancellationToken) =>
        await GetTripAsync(tripId, userId, cancellationToken) is { } trip
            && ExpensesOf(trip).RemoveAll(expense => expense.Id == expenseId) > 0;

    private Expense? found;

    // The domain shows its list read only; EF fills it in the same way, past the property.
    private static List<Expense> ExpensesOf(Trip trip) => (List<Expense>)trip.Expenses;

    private async Task RunBeforeWriteAsync()
    {
        if (BeforeNextWrite is not { } run)
            return;
        BeforeNextWrite = null;
        await run();
    }
}
