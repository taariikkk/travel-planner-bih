using System.ComponentModel.DataAnnotations;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Application.Services;

/// <summary>
/// Validates amounts with messages for the user, scopes every call to its owner and adds up the money. The rules of a
/// single amount live in <see cref="Expense"/> and <see cref="Trip"/>.
/// </summary>
public sealed class BudgetService(IExpenseRepository expenses, ITripRepository trips, TimeProvider clock) : IBudgetService
{
    public Task<IReadOnlyList<TripBudgetSummaryResponse>> ListAsync(Guid userId, CancellationToken cancellationToken) =>
        expenses.ListTotalsAsync(userId, cancellationToken);

    public async Task<TripBudgetResponse?> GetAsync(Guid userId, Guid tripId, CancellationToken cancellationToken) =>
        await expenses.GetTripAsync(tripId, userId, cancellationToken) is { } trip ? ToResponse(trip) : null;

    public async Task<TripBudgetResponse?> SetPlanAsync(
        Guid userId, Guid tripId, SetBudgetRequest request, CancellationToken cancellationToken)
    {
        if (request.PlannedKm is { } planned)
            ValidateAmount(planned, Trip.MaxPlannedBudgetKm);

        var trip = await trips.FindForUpdateAsync(tripId, userId, cancellationToken);
        if (trip is null)
            return null;
        trip.SetPlannedBudget(request.PlannedKm, clock.GetUtcNow());
        try
        {
            await trips.SaveChangesAsync(cancellationToken);
        }
        catch (StaleItineraryException)
        {
            // Only the trip's own row is written here, so losing means that the trip was deleted.
            return null;
        }
        return await GetAsync(userId, tripId, cancellationToken);
    }

    public async Task<TripBudgetResponse?> AddExpenseAsync(
        Guid userId, Guid tripId, ExpenseRequest request, CancellationToken cancellationToken)
    {
        var (category, amount) = Validate(request);
        if (await expenses.CountAsync(tripId, userId, cancellationToken) is not { } count)
            return null;
        // A soft limit, like the number of trips: two concurrent requests may both pass the count.
        if (count >= Expense.MaxPerTrip)
            throw new ExpenseLimitException();

        var expense = Expense.Create(tripId, category, amount, request.Description, clock.GetUtcNow());
        return await expenses.AddAsync(expense, cancellationToken)
            ? await GetAsync(userId, tripId, cancellationToken)
            : null;
    }

    public async Task<TripBudgetResponse?> UpdateExpenseAsync(
        Guid userId, Guid tripId, Guid expenseId, ExpenseRequest request, CancellationToken cancellationToken)
    {
        var (category, amount) = Validate(request);
        var expense = await expenses.FindForUpdateAsync(tripId, expenseId, userId, cancellationToken);
        expense?.Update(category, amount, request.Description);
        var saved = expense is not null && await expenses.SaveChangesAsync(cancellationToken);
        return await AnswerAsync(userId, tripId, expenseFound: saved, cancellationToken);
    }

    public async Task<TripBudgetResponse?> RemoveExpenseAsync(Guid userId, Guid tripId, Guid expenseId, CancellationToken cancellationToken)
    {
        var deleted = await expenses.DeleteAsync(tripId, expenseId, userId, cancellationToken);
        return await AnswerAsync(userId, tripId, expenseFound: deleted, cancellationToken);
    }

    /// <summary>The budget after a change; tells a missing expense from a missing trip, which comes first.</summary>
    private async Task<TripBudgetResponse?> AnswerAsync(Guid userId, Guid tripId, bool expenseFound, CancellationToken cancellationToken)
    {
        var budget = await GetAsync(userId, tripId, cancellationToken);
        return budget is null || expenseFound ? budget : throw new UnknownExpenseException();
    }

    private static (ExpenseCategory Category, decimal AmountKm) Validate(ExpenseRequest request)
    {
        if (!ExpenseCategories.TryParse(request.Category, out var category))
            throw new ValidationException(
                $"A category is one of: {string.Join(", ", ExpenseCategories.All.Select(ExpenseCategories.NameOf))}.");
        if (request.AmountKm is not { } amount)
            throw new ValidationException("An amount is required.");
        ValidateAmount(amount, Expense.MaxAmountKm);
        if (request.Description?.Trim().Length > Expense.MaxDescriptionLength)
            throw new ValidationException($"A description can contain at most {Expense.MaxDescriptionLength} characters.");
        return (category, amount);
    }

    private static void ValidateAmount(decimal amountKm, decimal max)
    {
        if (!KmAmount.IsValid(amountKm, max))
            throw new ValidationException(FormattableString.Invariant($"An amount is 0.01 to {max:0} KM, with at most two decimals."));
    }

    private static TripBudgetResponse ToResponse(Trip trip) => new(
        trip.Id, trip.Title, trip.StartDate, trip.EndDate, trip.DayCount, trip.Travelers,
        trip.PlannedBudgetKM,
        trip.Expenses.Sum(expense => expense.AmountKM),
        ExpenseCategories.All
            .Select(category => new CategoryTotalResponse(
                ExpenseCategories.NameOf(category),
                trip.Expenses.Where(expense => expense.Category == category).Sum(expense => expense.AmountKM)))
            .ToList(),
        trip.Expenses
            .OrderByDescending(expense => expense.CreatedAt)
            .ThenBy(expense => expense.Id)
            .Select(expense => new ExpenseResponse(
                expense.Id, ExpenseCategories.NameOf(expense.Category), expense.AmountKM, expense.Description, expense.CreatedAt))
            .ToList());
}
