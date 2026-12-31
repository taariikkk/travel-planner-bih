using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

/// <summary>
/// What the user plans to spend and has spent on their trips, in KM. A null result means the trip does not exist or is
/// not the user's, and every change answers with the whole budget, so that no client has to add up money itself.
/// Invalid input throws <see cref="System.ComponentModel.DataAnnotations.ValidationException"/>, an expense that is
/// not on the trip <see cref="Exceptions.UnknownExpenseException"/>, and a day that the trip does not have
/// <see cref="Exceptions.UnknownTripDayException"/>.
/// </summary>
public interface IBudgetService
{
    /// <summary>Every trip of the user, also those without expenses, newest change first.</summary>
    Task<IReadOnlyList<TripBudgetSummaryResponse>> ListAsync(Guid userId, CancellationToken cancellationToken);
    Task<TripBudgetResponse?> GetAsync(Guid userId, Guid tripId, CancellationToken cancellationToken);
    Task<TripBudgetResponse?> SetPlanAsync(Guid userId, Guid tripId, SetBudgetRequest request, CancellationToken cancellationToken);

    /// <summary>Throws <see cref="Exceptions.ExpenseLimitException"/> when the trip is full.</summary>
    Task<TripBudgetResponse?> AddExpenseAsync(Guid userId, Guid tripId, ExpenseRequest request, CancellationToken cancellationToken);
    Task<TripBudgetResponse?> UpdateExpenseAsync(Guid userId, Guid tripId, Guid expenseId, ExpenseRequest request, CancellationToken cancellationToken);
    Task<TripBudgetResponse?> RemoveExpenseAsync(Guid userId, Guid tripId, Guid expenseId, CancellationToken cancellationToken);
}
