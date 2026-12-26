using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

public interface IAccommodationService
{
    /// <summary>The places to stay of a destination, cheapest first; null when there is no such destination.</summary>
    Task<IReadOnlyList<AccommodationResponse>?> GetByDestinationAsync(Guid destinationId, CancellationToken cancellationToken);
}
