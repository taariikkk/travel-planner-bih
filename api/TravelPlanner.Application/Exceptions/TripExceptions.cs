using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.Services;

namespace TravelPlanner.Application.Exceptions;

public sealed class TripLimitReachedException()
    : Exception($"A user can have at most {TripService.MaxTripsPerUser} trips.");

public sealed class TripDestinationLimitException()
    : Exception($"A trip can have at most {Trip.MaxDestinations} destinations.");

/// <summary>The update would drop days that still hold <see cref="ItemCount"/> itinerary items.</summary>
public sealed class PlannedDaysWouldBeRemovedException(int itemCount)
    : Exception($"Shortening the trip would remove {itemCount} planned itinerary items.")
{
    public int ItemCount { get; } = itemCount;
}

/// <summary>The destination does not exist or is not a destination (IsDestination = false).</summary>
public sealed class UnknownDestinationException() : Exception("Destination was not found.");

/// <summary>The day already holds the most items a day may have.</summary>
public sealed class ItineraryItemLimitException() : Exception($"A day can have at most {Trip.MaxItemsPerDay} items.");

/// <summary>The trip has no such day, for example because it was shortened in another tab.</summary>
public sealed class UnknownTripDayException() : Exception("The trip has no such day.");

/// <summary>The item is not on this trip, for example because it was removed in another tab.</summary>
public sealed class UnknownItineraryItemException() : Exception("The itinerary item was not found.");

public sealed class UnknownPlaceException() : Exception("Place was not found.");

public sealed class UnknownAccommodationException() : Exception("Accommodation was not found.");

/// <summary>The request describes a day that has changed since the client read it. The client should read the trip again.</summary>
public sealed class StaleItineraryException(Exception? innerException = null)
    : Exception("The itinerary has changed. Read the trip again.", innerException);
