using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Api.Tests.Fakes;

/// <summary>What a saved destination or place points to, as the list describes it.</summary>
internal sealed record SavedTarget(TripPlaceResponse? Place = null, TripDestinationResponse? Destination = null);

/// <summary>Keeps saved places in memory with the rules of SavedPlaceRepository: a target has to exist and is saved once per user.</summary>
internal sealed class InMemorySavedPlaceRepository : ISavedPlaceRepository
{
    private readonly List<SavedPlace> savedPlaces = [];

    /// <summary>The destinations and places that exist, by id.</summary>
    public Dictionary<Guid, SavedTarget> Targets { get; } = [];

    public Task<SavedPlace?> AddAsync(SavedPlace savedPlace, CancellationToken cancellationToken)
    {
        var existing = savedPlaces.SingleOrDefault(saved =>
            saved.UserId == savedPlace.UserId && saved.DestinationId == savedPlace.DestinationId && saved.PlaceId == savedPlace.PlaceId);
        if (existing is not null) return Task.FromResult<SavedPlace?>(existing);
        if (!Targets.ContainsKey(TargetOf(savedPlace))) return Task.FromResult<SavedPlace?>(null);
        savedPlaces.Add(savedPlace);
        return Task.FromResult<SavedPlace?>(savedPlace);
    }

    public Task<bool> RemoveAsync(Guid id, Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult(savedPlaces.RemoveAll(saved => saved.Id == id && saved.UserId == userId) > 0);

    public Task<IReadOnlyList<SavedPlaceResponse>> ListForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<SavedPlaceResponse>>(savedPlaces
            .Where(saved => saved.UserId == userId)
            .Reverse()
            .Select(saved => (saved, target: Targets[TargetOf(saved)]))
            .Select(item => new SavedPlaceResponse(
                item.saved.Id, item.saved.DestinationId, item.saved.PlaceId, item.saved.CreatedAt, item.target.Place, item.target.Destination))
            .ToList());

    public Task<bool> ExistsForDestinationAsync(Guid userId, Guid destinationId, CancellationToken cancellationToken) =>
        Task.FromResult(savedPlaces.Any(saved => saved.UserId == userId && saved.DestinationId == destinationId));

    public Task<bool> ExistsForPlaceAsync(Guid userId, Guid placeId, CancellationToken cancellationToken) =>
        Task.FromResult(savedPlaces.Any(saved => saved.UserId == userId && saved.PlaceId == placeId));

    private static Guid TargetOf(SavedPlace saved) => saved.DestinationId ?? saved.PlaceId!.Value;
}
