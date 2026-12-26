using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

public interface IDestinationRepository
{
    Task<IReadOnlyList<Destination>> GetAllWithTranslationsAsync(CancellationToken cancellationToken);

    /// <summary>Null when there is no such destination; a destination without coordinates has an empty centre.</summary>
    Task<DestinationCentre?> FindCentreAsync(Guid id, CancellationToken cancellationToken);
}
