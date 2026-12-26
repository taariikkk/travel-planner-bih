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

    // The itinerary. Besides invalid input, these throw for an unknown day, item or place, for a full day, and
    // StaleItineraryException when the request describes a day that has changed since the caller read it.
    Task<TripDetailsResponse?> AddItemAsync(Guid userId, Guid tripId, int dayNumber, AddItineraryItemRequest request, CancellationToken cancellationToken);
    Task<TripDetailsResponse?> UpdateItemAsync(Guid userId, Guid tripId, Guid itemId, UpdateItineraryItemRequest request, CancellationToken cancellationToken);
    Task<TripDetailsResponse?> RemoveItemAsync(Guid userId, Guid tripId, Guid itemId, CancellationToken cancellationToken);
    Task<TripDetailsResponse?> MoveItemAsync(Guid userId, Guid tripId, Guid itemId, MoveItineraryItemRequest request, CancellationToken cancellationToken);
    Task<TripDetailsResponse?> ReorderDayAsync(Guid userId, Guid tripId, int dayNumber, ReorderDayRequest request, CancellationToken cancellationToken);

    /// <summary>Sets where the traveller sleeps on the named nights. Throws for an unknown day or accommodation.</summary>
    Task<TripDetailsResponse?> SetNightsAsync(Guid userId, Guid tripId, SetTripNightsRequest request, CancellationToken cancellationToken);
}
