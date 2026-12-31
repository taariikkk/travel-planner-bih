using Microsoft.EntityFrameworkCore;
using Npgsql;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Infrastructure.Repositories;

public sealed class ExpenseRepository(ApplicationDbContext context) : IExpenseRepository
{
    // Ownership is part of every query, as in TripRepository.
    private IQueryable<Trip> OwnedTrips(Guid userId) => context.Trips.Where(trip => trip.UserId == userId);

    private IQueryable<Expense> Owned(Guid tripId, Guid expenseId, Guid userId) =>
        context.Expenses.Where(expense => expense.Id == expenseId && expense.TripId == tripId && expense.Trip.UserId == userId);

    // Split, so that the destination does not come again with every expense.
    public Task<Trip?> GetTripAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        OwnedTrips(userId)
            .AsNoTracking()
            .AsSplitQuery()
            .Include(trip => trip.Expenses).ThenInclude(expense => expense.TripDay)
            // In the order of TripPresentation.
            .Include(trip => trip.Destinations.OrderBy(link => link.Position).ThenBy(link => link.DestinationId).Take(1))
                .ThenInclude(link => link.Destination)
            .SingleOrDefaultAsync(trip => trip.Id == tripId, cancellationToken);

    public async Task<IReadOnlyList<CategorySum>> SumByCategoryAsync(Guid userId, CancellationToken cancellationToken) =>
        await context.Expenses
            .Where(expense => expense.Trip.UserId == userId)
            .GroupBy(expense => new { expense.TripId, expense.Category })
            .Select(group => new CategorySum(group.Key.TripId, group.Key.Category, group.Sum(expense => expense.AmountKM)))
            .ToListAsync(cancellationToken);

    public Task<int?> CountAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        OwnedTrips(userId)
            .Where(trip => trip.Id == tripId)
            .Select(trip => (int?)trip.Expenses.Count)
            .SingleOrDefaultAsync(cancellationToken);

    public Task<Guid?> FindDayIdAsync(Guid tripId, int dayNumber, Guid userId, CancellationToken cancellationToken) =>
        context.TripDays
            .Where(day => day.TripId == tripId && day.DayNumber == dayNumber && day.Trip.UserId == userId)
            .Select(day => (Guid?)day.Id)
            .SingleOrDefaultAsync(cancellationToken);

    public async Task<bool> AddAsync(Expense expense, CancellationToken cancellationToken)
    {
        context.Expenses.Add(expense);
        try
        {
            await context.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateException exception) when (PointsToMissingRow(exception))
        {
            return false;
        }
    }

    public Task<Expense?> FindForUpdateAsync(Guid tripId, Guid expenseId, Guid userId, CancellationToken cancellationToken) =>
        Owned(tripId, expenseId, userId).SingleOrDefaultAsync(cancellationToken);

    public async Task<bool> SaveChangesAsync(CancellationToken cancellationToken)
    {
        try
        {
            await context.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateConcurrencyException)
        {
            return false;
        }
        // An expense never moves to another trip, so the missing row is its new day.
        catch (DbUpdateException exception) when (PointsToMissingRow(exception))
        {
            throw new UnknownTripDayException();
        }
    }

    public async Task<bool> DeleteAsync(Guid tripId, Guid expenseId, Guid userId, CancellationToken cancellationToken) =>
        await Owned(tripId, expenseId, userId).ExecuteDeleteAsync(cancellationToken) > 0;

    private static bool PointsToMissingRow(DbUpdateException exception) =>
        exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.ForeignKeyViolation };
}
