using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

/// <summary>
/// Expenses of the user's trips. Every read and delete is scoped to the owner of the trip in the query itself, and
/// none of them loads the itinerary.
/// </summary>
public interface IExpenseRepository
{
    /// <summary>Read-only; <see cref="Trip.Expenses"/> loaded in no particular order; null when missing or not the user's.</summary>
    Task<Trip?> GetTripAsync(Guid tripId, Guid userId, CancellationToken cancellationToken);

    /// <summary>Every trip of the user with its total, summed by the database; newest <see cref="Trip.UpdatedAt"/> first.</summary>
    Task<IReadOnlyList<TripBudgetSummaryResponse>> ListTotalsAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>How many expenses the trip has; null when the trip is missing or not the user's.</summary>
    Task<int?> CountAsync(Guid tripId, Guid userId, CancellationToken cancellationToken);

    /// <summary>False when the trip was deleted meanwhile. The caller has already checked whose trip it is.</summary>
    Task<bool> AddAsync(Expense expense, CancellationToken cancellationToken);

    /// <summary>Tracked; null when it is missing, on another trip or not the user's.</summary>
    Task<Expense?> FindForUpdateAsync(Guid tripId, Guid expenseId, Guid userId, CancellationToken cancellationToken);

    /// <summary>Saves an expense from <see cref="FindForUpdateAsync"/>; false when it was deleted meanwhile.</summary>
    Task<bool> SaveChangesAsync(CancellationToken cancellationToken);

    Task<bool> DeleteAsync(Guid tripId, Guid expenseId, Guid userId, CancellationToken cancellationToken);
}
