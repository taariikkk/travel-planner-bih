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
