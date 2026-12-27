namespace TravelPlanner.Application.DTOs;

public sealed record SavePlaceRequest(Guid? DestinationId, Guid? PlaceId);

/// <summary>
/// <paramref name="Place"/> describes a saved place, and <paramref name="Destination"/> a saved destination or the nearest destination
/// that a saved place belongs to. The answer to saving has neither.
/// </summary>
public sealed record SavedPlaceResponse(
    Guid Id, Guid? DestinationId, Guid? PlaceId, DateTimeOffset CreatedAt,
    TripPlaceResponse? Place = null, TripDestinationResponse? Destination = null);
