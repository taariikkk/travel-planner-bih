using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

/// <summary>
/// The user's trips. A null or false result means the trip does not exist or is not the user's.
/// Invalid input throws <see cref="System.ComponentModel.DataAnnotations.ValidationException"/>.
/// </summary>
public interface ITripService
{
    Task<IReadOnlyList<TripSummaryResponse>> ListAsync(Guid userId, CancellationToken cancellationToken);
    Task<TripDetailsResponse?> GetAsync(Guid userId, Guid tripId, CancellationToken cancellationToken);
    Task<TripDetailsResponse> CreateAsync(Guid userId, CreateTripRequest request, CancellationToken cancellationToken);
    Task<TripDetailsResponse?> UpdateAsync(Guid userId, Guid tripId, UpdateTripRequest request, CancellationToken cancellationToken);
    Task<bool> DeleteAsync(Guid userId, Guid tripId, CancellationToken cancellationToken);

    /// <summary>Appends a destination; adding one the trip already has changes nothing and returns the details.</summary>
    Task<TripDetailsResponse?> AddDestinationAsync(Guid userId, Guid tripId, AddTripDestinationRequest request, CancellationToken cancellationToken);
}
