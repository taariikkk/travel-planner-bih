using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Api.Tests.Fakes;

/// <summary>Links to the trips of an <see cref="InMemoryTripRepository"/>, with the rules of ShareLinkRepository.</summary>
internal sealed class InMemoryShareLinkRepository(InMemoryTripRepository trips) : IShareLinkRepository
{
    private readonly List<ShareLink> links = [];

    /// <summary>How often a trip was looked up by a token.</summary>
    public int TokenLookups { get; private set; }

    /// <summary>Runs just before the next link is added, as another request would.</summary>
    public Func<Task>? BeforeNextAdd { get; set; }

    public Task<bool> OwnsTripAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult(Owns(tripId, userId));

    public Task<ShareLink?> FindAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult(Owns(tripId, userId) ? links.SingleOrDefault(link => link.TripId == tripId) : null);

    public async Task<bool> AddAsync(ShareLink link, CancellationToken cancellationToken)
    {
        if (BeforeNextAdd is { } run)
        {
            BeforeNextAdd = null;
            await run();
        }
        if (!trips.Has(link.TripId) || links.Any(other => other.TripId == link.TripId))
            return false;
        links.Add(link);
        return true;
    }

    public Task DeleteAsync(Guid tripId, Guid userId, CancellationToken cancellationToken)
    {
        if (Owns(tripId, userId))
            links.RemoveAll(link => link.TripId == tripId);
        return Task.CompletedTask;
    }

    public async Task<Trip?> FindSharedTripAsync(string token, CancellationToken cancellationToken)
    {
        TokenLookups++;
        // The database deletes the links of a deleted trip.
        return links.SingleOrDefault(link => link.Token == token) is { } link && trips.Has(link.TripId)
            ? await trips.GetDetailsAsync(link.TripId, trips.Stored(link.TripId).UserId, cancellationToken)
            : null;
    }

    private bool Owns(Guid tripId, Guid userId) => trips.Has(tripId) && trips.Stored(tripId).UserId == userId;
}
