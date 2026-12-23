using Microsoft.EntityFrameworkCore;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Infrastructure.Repositories;

public sealed class TripRepository(ApplicationDbContext context) : ITripRepository
{
    // Ownership is part of every query: another user's trip is indistinguishable from a missing one.
    private IQueryable<Trip> Owned(Guid userId) => context.Trips.Where(trip => trip.UserId == userId);

    public async Task<IReadOnlyList<Trip>> ListForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        await Owned(userId)
            .AsNoTracking()
            .AsSplitQuery()
            .Include(trip => trip.Destinations).ThenInclude(link => link.Destination)
            .OrderByDescending(trip => trip.UpdatedAt)
            .ThenBy(trip => trip.Id)
            .ToListAsync(cancellationToken);

    public Task<Trip?> GetDetailsAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        Owned(userId)
            .AsNoTracking()
            .AsSplitQuery()
            .Include(trip => trip.Destinations).ThenInclude(link => link.Destination)
            .Include(trip => trip.Days).ThenInclude(day => day.ItineraryItems).ThenInclude(item => item.Place)
            .SingleOrDefaultAsync(trip => trip.Id == tripId, cancellationToken);

    public Task<Trip?> FindForUpdateAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        Owned(userId)
            .AsSplitQuery()
            .Include(trip => trip.Destinations)
            .Include(trip => trip.Days).ThenInclude(day => day.ItineraryItems)
            .SingleOrDefaultAsync(trip => trip.Id == tripId, cancellationToken);

    public Task<int> CountForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        Owned(userId).CountAsync(cancellationToken);

    public async Task<IReadOnlySet<Guid>> FindPlannableDestinationIdsAsync(IReadOnlyCollection<Guid> destinationIds, CancellationToken cancellationToken)
    {
        if (destinationIds.Count == 0)
            return new HashSet<Guid>();

        var ids = destinationIds.ToArray();
        var plannable = await context.Destinations
            .Where(destination => ids.Contains(destination.Id) && destination.IsDestination)
            .Select(destination => destination.Id)
            .ToListAsync(cancellationToken);
        return plannable.ToHashSet();
    }

    public async Task AddAsync(Trip trip, CancellationToken cancellationToken)
    {
        await context.Trips.AddAsync(trip, cancellationToken);
        await context.SaveChangesAsync(cancellationToken);
    }

    // The database cascades days, itinerary items, expenses and destination links.
    public async Task<bool> DeleteAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        await Owned(userId).Where(trip => trip.Id == tripId).ExecuteDeleteAsync(cancellationToken) > 0;

    public Task SaveChangesAsync(CancellationToken cancellationToken) => context.SaveChangesAsync(cancellationToken);
}
