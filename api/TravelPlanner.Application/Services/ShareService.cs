using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Application.Services;

public sealed class ShareService(IShareLinkRepository links, TimeProvider clock) : IShareService
{
    public async Task<TripSharing?> GetAsync(Guid userId, Guid tripId, CancellationToken cancellationToken)
    {
        if (await links.FindAsync(tripId, userId, cancellationToken) is { } link)
            return new TripSharing(ToResponse(link));
        return await links.OwnsTripAsync(tripId, userId, cancellationToken) ? new TripSharing(null) : null;
    }

    public async Task<ShareLinkResponse?> ShareAsync(Guid userId, Guid tripId, CancellationToken cancellationToken)
    {
        // Goes round again only when another request has just added or removed the link, or deleted the trip.
        while (true)
        {
            if (await links.FindAsync(tripId, userId, cancellationToken) is { } existing)
                return ToResponse(existing);
            if (!await links.OwnsTripAsync(tripId, userId, cancellationToken))
                return null;
            var link = ShareLink.Create(tripId, ShareLinkPermission.Read, clock.GetUtcNow());
            if (await links.AddAsync(link, cancellationToken))
                return ToResponse(link);
        }
    }

    public async Task<bool> StopAsync(Guid userId, Guid tripId, CancellationToken cancellationToken)
    {
        if (!await links.OwnsTripAsync(tripId, userId, cancellationToken))
            return false;
        await links.DeleteAsync(tripId, userId, cancellationToken);
        return true;
    }

    public async Task<SharedTripResponse?> OpenAsync(string token, CancellationToken cancellationToken) =>
        ShareLink.IsToken(token) && await links.FindSharedTripAsync(token, cancellationToken) is { } trip
            ? TripPresentation.ToShared(trip)
            : null;

    private static ShareLinkResponse ToResponse(ShareLink link) => new(link.Token, link.CreatedAt);
}
