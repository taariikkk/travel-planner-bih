using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

/// <summary>Shows a trip to people without an account. For the owner, a trip that is missing and one that is not theirs are the same.</summary>
public interface IShareService
{
    /// <summary>Null when the trip is missing or not the user's.</summary>
    Task<TripSharing?> GetAsync(Guid userId, Guid tripId, CancellationToken cancellationToken);

    /// <summary>Makes the link, or returns the one that exists. Null when the trip is missing or not the user's.</summary>
    Task<ShareLinkResponse?> ShareAsync(Guid userId, Guid tripId, CancellationToken cancellationToken);

    /// <summary>The link stops working at once, and the next one is another. False when the trip is missing or not the user's.</summary>
    Task<bool> StopAsync(Guid userId, Guid tripId, CancellationToken cancellationToken);

    /// <summary>The trip behind a link; null for a token that is malformed, unknown or turned off.</summary>
    Task<SharedTripResponse?> OpenAsync(string token, CancellationToken cancellationToken);
}
