using TravelPlanner.Api.Domain.Entities;

namespace TravelPlanner.Application.Interfaces;

/// <summary>
/// Read-only links to trips. Everything the owner does is scoped to them in the query itself; only
/// <see cref="FindSharedTripAsync"/> asks for no owner, because the token is the permission.
/// </summary>
public interface IShareLinkRepository
{
    Task<bool> OwnsTripAsync(Guid tripId, Guid userId, CancellationToken cancellationToken);

    /// <summary>Null when the trip has no link, is missing or is not the user's.</summary>
    Task<ShareLink?> FindAsync(Guid tripId, Guid userId, CancellationToken cancellationToken);

    /// <summary>False when the trip is gone or another request was first to add its link.</summary>
    Task<bool> AddAsync(ShareLink link, CancellationToken cancellationToken);

    /// <summary>Does nothing when there is no link.</summary>
    Task DeleteAsync(Guid tripId, Guid userId, CancellationToken cancellationToken);

    /// <summary>Read-only; loaded like <see cref="ITripRepository.GetDetailsAsync"/>.</summary>
    Task<Trip?> FindSharedTripAsync(string token, CancellationToken cancellationToken);
}
