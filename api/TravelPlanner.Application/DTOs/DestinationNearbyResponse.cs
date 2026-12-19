namespace TravelPlanner.Application.DTOs;

public sealed record DestinationNearbyResponse(Guid Id, string Slug, string Name, string Type, string Region,
    double Latitude, double Longitude, double DistanceKm, string? ImageUrl, ImageAttributionResponse? ImageAttribution);
