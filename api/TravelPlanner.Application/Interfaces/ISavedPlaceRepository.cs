using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

public interface ISavedPlaceRepository
{
    /// <summary>Saves idempotently; returns null when the destination or place does not exist.</summary>
    Task<SavedPlace?> AddAsync(SavedPlace savedPlace, CancellationToken cancellationToken);
    /// <summary>Removes the user's own saved place; returns false when no such record belongs to the user.</summary>
    Task<bool> RemoveAsync(Guid id, Guid userId, CancellationToken cancellationToken);
    /// <summary>The user's saved destinations and places as they are shown, newest first.</summary>
    Task<IReadOnlyList<SavedPlaceResponse>> ListForUserAsync(Guid userId, CancellationToken cancellationToken);
    Task<bool> ExistsForDestinationAsync(Guid userId, Guid destinationId, CancellationToken cancellationToken);
    Task<bool> ExistsForPlaceAsync(Guid userId, Guid placeId, CancellationToken cancellationToken);
}
