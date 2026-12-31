using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.Exceptions;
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

    public async Task<Trip?> GetTripAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        await trips.GetDetailsAsync(tripId, userId, cancellationToken) is { } trip ? WithExpenseDays(trip) : null;

    public async Task<IReadOnlyList<CategorySum>> SumByCategoryAsync(Guid userId, CancellationToken cancellationToken) =>
        (await trips.ListForUserAsync(userId, cancellationToken))
            .SelectMany(trip => trip.Expenses)
            .GroupBy(expense => (expense.TripId, expense.Category))
            .Select(group => new CategorySum(group.Key.TripId, group.Key.Category, group.Sum(expense => expense.AmountKM)))
            .ToList();

    public async Task<int?> CountAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        (await GetTripAsync(tripId, userId, cancellationToken))?.Expenses.Count;

    public async Task<bool> AddAsync(Expense expense, CancellationToken cancellationToken)
    {
        await RunBeforeWriteAsync();
        if (!trips.Has(expense.TripId) || !HasDay(expense))
            return false;
        ExpensesOf(trips.Stored(expense.TripId)).Add(expense);
        return true;
    }

    public async Task<Guid?> FindDayIdAsync(Guid tripId, int dayNumber, Guid userId, CancellationToken cancellationToken) =>
        (await GetTripAsync(tripId, userId, cancellationToken))?.FindDay(dayNumber)?.Id;

    public async Task<Expense?> FindForUpdateAsync(Guid tripId, Guid expenseId, Guid userId, CancellationToken cancellationToken) =>
        found = (await GetTripAsync(tripId, userId, cancellationToken))?.Expenses.SingleOrDefault(expense => expense.Id == expenseId);

    public async Task<bool> SaveChangesAsync(CancellationToken cancellationToken)
    {
        await RunBeforeWriteAsync();
        if (found is null || !trips.Has(found.TripId) || !trips.Stored(found.TripId).Expenses.Contains(found))
            return false;
        return HasDay(found) ? true : throw new UnknownTripDayException();
    }

    public async Task<bool> DeleteAsync(Guid tripId, Guid expenseId, Guid userId, CancellationToken cancellationToken) =>
        await GetTripAsync(tripId, userId, cancellationToken) is { } trip
            && ExpensesOf(trip).RemoveAll(expense => expense.Id == expenseId) > 0;

    private Expense? found;

    // The domain shows its list read only; EF fills it in the same way, past the property.
    private static List<Expense> ExpensesOf(Trip trip) => (List<Expense>)trip.Expenses;

    private bool HasDay(Expense expense) =>
        expense.TripDayId is not { } dayId || trips.Stored(expense.TripId).Days.Any(day => day.Id == dayId);

    /// <summary>Attaches the days, as the real Include does. A day that is gone is cleared, as the foreign key does.</summary>
    private static Trip WithExpenseDays(Trip trip)
    {
        foreach (var expense in trip.Expenses)
        {
            expense.TripDay = trip.Days.SingleOrDefault(day => day.Id == expense.TripDayId);
            if (expense.TripDay is null)
                expense.Update(expense.Category, expense.AmountKM, expense.Description, tripDayId: null);
        }
        return trip;
    }

    private async Task RunBeforeWriteAsync()
    {
        if (BeforeNextWrite is not { } run)
            return;
        BeforeNextWrite = null;
        await run();
    }
}
