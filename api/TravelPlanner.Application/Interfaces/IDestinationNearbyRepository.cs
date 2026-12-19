using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

public interface IDestinationNearbyRepository
{
    /// <returns>null for an unknown slug; empty when the origin has no coordinates.</returns>
    Task<IReadOnlyList<DestinationNearbyResponse>?> GetNearbyAsync(string slug, int limit, CancellationToken cancellationToken);
}
