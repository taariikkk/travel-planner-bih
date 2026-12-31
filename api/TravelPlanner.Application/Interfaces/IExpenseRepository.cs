using TravelPlanner.Api.Domain.Entities;

namespace TravelPlanner.Application.Interfaces;

/// <summary>What one trip has cost in one category.</summary>
public sealed record CategorySum(Guid TripId, ExpenseCategory Category, decimal AmountKm);

/// <summary>
/// Expenses of the user's trips. Every read and delete is scoped to the owner of the trip in the query itself, and
/// none of them loads the itinerary.
/// </summary>
public interface IExpenseRepository
{
    /// <summary>
    /// Read-only; null when missing or not the user's. <see cref="Trip.Expenses"/> are loaded with their days, in no particular
    /// order, and of <see cref="Trip.Destinations"/> only the first.
    /// </summary>
    Task<Trip?> GetTripAsync(Guid tripId, Guid userId, CancellationToken cancellationToken);

    /// <summary>The expenses of all the user's trips, summed by the database. A category without expenses has no sum.</summary>
    Task<IReadOnlyList<CategorySum>> SumByCategoryAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>How many expenses the trip has; null when the trip is missing or not the user's.</summary>
    Task<int?> CountAsync(Guid tripId, Guid userId, CancellationToken cancellationToken);

    /// <summary>The id of a day of the trip; null when there is no such day or the trip is not the user's.</summary>
    Task<Guid?> FindDayIdAsync(Guid tripId, int dayNumber, Guid userId, CancellationToken cancellationToken);

    /// <summary>False when the trip or the day was deleted meanwhile. The caller has already checked whose trip it is.</summary>
    Task<bool> AddAsync(Expense expense, CancellationToken cancellationToken);

    /// <summary>Tracked; null when it is missing, on another trip or not the user's.</summary>
    Task<Expense?> FindForUpdateAsync(Guid tripId, Guid expenseId, Guid userId, CancellationToken cancellationToken);

    /// <summary>
    /// Saves an expense from <see cref="FindForUpdateAsync"/>; false when it was deleted meanwhile. Throws
    /// <see cref="Exceptions.UnknownTripDayException"/> when only its new day was.
    /// </summary>
    Task<bool> SaveChangesAsync(CancellationToken cancellationToken);

    Task<bool> DeleteAsync(Guid tripId, Guid expenseId, Guid userId, CancellationToken cancellationToken);
}
