using Microsoft.EntityFrameworkCore;
using Npgsql;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Infrastructure.Repositories;

public sealed class ExpenseRepository(ApplicationDbContext context) : IExpenseRepository
{
    // Ownership is part of every query, as in TripRepository.
    private IQueryable<Trip> OwnedTrips(Guid userId) => context.Trips.Where(trip => trip.UserId == userId);

    private IQueryable<Expense> Owned(Guid tripId, Guid expenseId, Guid userId) =>
        context.Expenses.Where(expense => expense.Id == expenseId && expense.TripId == tripId && expense.Trip.UserId == userId);

    public Task<Trip?> GetTripAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        OwnedTrips(userId)
            .AsNoTracking()
            .Include(trip => trip.Expenses)
            .SingleOrDefaultAsync(trip => trip.Id == tripId, cancellationToken);

    public async Task<IReadOnlyList<TripBudgetSummaryResponse>> ListTotalsAsync(Guid userId, CancellationToken cancellationToken) =>
        await OwnedTrips(userId)
            .OrderByDescending(trip => trip.UpdatedAt)
            .ThenBy(trip => trip.Id)
            .Select(trip => new TripBudgetSummaryResponse(
                trip.Id, trip.Title, trip.StartDate, trip.EndDate, trip.DayCount,
                trip.PlannedBudgetKM, trip.Expenses.Sum(expense => expense.AmountKM), trip.UpdatedAt))
            .ToListAsync(cancellationToken);

    public Task<int?> CountAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        OwnedTrips(userId)
            .Where(trip => trip.Id == tripId)
            .Select(trip => (int?)trip.Expenses.Count)
            .SingleOrDefaultAsync(cancellationToken);

    public async Task<bool> AddAsync(Expense expense, CancellationToken cancellationToken)
    {
        context.Expenses.Add(expense);
        try
        {
            await context.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.ForeignKeyViolation })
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
    }

    public async Task<bool> DeleteAsync(Guid tripId, Guid expenseId, Guid userId, CancellationToken cancellationToken) =>
        await Owned(tripId, expenseId, userId).ExecuteDeleteAsync(cancellationToken) > 0;
}
