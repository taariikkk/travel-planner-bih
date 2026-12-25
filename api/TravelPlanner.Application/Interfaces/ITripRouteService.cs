using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

public interface ITripRouteService
{
    /// <summary>
    /// The route of one day; null when the trip is missing or not the user's. Nothing is stored: the provider's terms
    /// do not allow it, so every call asks again.
    /// </summary>
    /// <exception cref="Exceptions.UnknownTripDayException">The trip has no such day.</exception>
    Task<DayRouteResponse?> GetDayRouteAsync(Guid userId, Guid tripId, int dayNumber, CancellationToken cancellationToken);
}
