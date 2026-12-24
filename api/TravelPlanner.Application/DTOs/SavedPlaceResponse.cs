namespace TravelPlanner.Application.DTOs;

public sealed record SavePlaceRequest(Guid? DestinationId, Guid? PlaceId);

/// <summary><paramref name="Place"/> describes a saved place in the list; it is null for a saved destination and in the answer to saving.</summary>
public sealed record SavedPlaceResponse(Guid Id, Guid? DestinationId, Guid? PlaceId, DateTimeOffset CreatedAt, TripPlaceResponse? Place = null);
