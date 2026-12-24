using Microsoft.EntityFrameworkCore;
using Npgsql;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Infrastructure.Repositories;

public sealed class SavedPlaceRepository(ApplicationDbContext context) : ISavedPlaceRepository
{
    public async Task<SavedPlace?> AddAsync(SavedPlace savedPlace, CancellationToken cancellationToken)
    {
        var existing = await FindExistingAsync(savedPlace.UserId, savedPlace.DestinationId, savedPlace.PlaceId, cancellationToken);
        if (existing is not null)
            return existing;
        if (!await TargetExistsAsync(savedPlace, cancellationToken))
            return null;

        await context.SavedPlaces.AddAsync(savedPlace, cancellationToken);
        try
        {
            await context.SaveChangesAsync(cancellationToken);
            return savedPlace;
        }
        catch (DbUpdateException exception)
        {
            context.Entry(savedPlace).State = EntityState.Detached;
            // The target was deleted between the check and the insert.
            if (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.ForeignKeyViolation })
                return null;

            // The partial unique indexes also make concurrent requests idempotent.
            var concurrentSavedPlace = await FindExistingAsync(savedPlace.UserId, savedPlace.DestinationId, savedPlace.PlaceId, cancellationToken);
            if (concurrentSavedPlace is not null)
                return concurrentSavedPlace;

            throw;
        }
    }

    public async Task<bool> RemoveAsync(Guid id, Guid userId, CancellationToken cancellationToken)
    {
        // Ownership is part of the query: another user's record is indistinguishable from a missing one.
        var savedPlace = await context.SavedPlaces.SingleOrDefaultAsync(place => place.Id == id && place.UserId == userId, cancellationToken);
        if (savedPlace is null)
            return false;

        context.SavedPlaces.Remove(savedPlace);
        await context.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<IReadOnlyList<SavedPlace>> ListForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        await context.SavedPlaces
            .AsNoTracking()
            .Include(place => place.Place)
            .Where(place => place.UserId == userId)
            .OrderByDescending(place => place.CreatedAt)
            .ToListAsync(cancellationToken);

    public Task<bool> ExistsForDestinationAsync(Guid userId, Guid destinationId, CancellationToken cancellationToken) =>
        context.SavedPlaces.AnyAsync(place => place.UserId == userId && place.DestinationId == destinationId, cancellationToken);

    public Task<bool> ExistsForPlaceAsync(Guid userId, Guid placeId, CancellationToken cancellationToken) =>
        context.SavedPlaces.AnyAsync(place => place.UserId == userId && place.PlaceId == placeId, cancellationToken);

    private Task<bool> TargetExistsAsync(SavedPlace savedPlace, CancellationToken cancellationToken) =>
        savedPlace.DestinationId is { } destinationId
            ? context.Destinations.AnyAsync(destination => destination.Id == destinationId, cancellationToken)
            : context.Places.AnyAsync(place => place.Id == savedPlace.PlaceId, cancellationToken);

    private Task<SavedPlace?> FindExistingAsync(Guid userId, Guid? destinationId, Guid? placeId, CancellationToken cancellationToken) =>
        destinationId is { } destination
            ? context.SavedPlaces.SingleOrDefaultAsync(savedPlace => savedPlace.UserId == userId && savedPlace.DestinationId == destination, cancellationToken)
            : context.SavedPlaces.SingleOrDefaultAsync(savedPlace => savedPlace.UserId == userId && savedPlace.PlaceId == placeId, cancellationToken);
}
