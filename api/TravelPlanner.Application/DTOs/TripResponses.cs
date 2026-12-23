namespace TravelPlanner.Application.DTOs;

public sealed record TripDestinationResponse(
    Guid Id, string Slug, string Name, string Type, string Region,
    double? Latitude, double? Longitude, string? ImageUrl, ImageAttributionResponse? ImageAttribution);

public sealed record TripSummaryResponse(
    Guid Id, string Title, DateOnly? StartDate, DateOnly? EndDate, int DayCount, int Travelers,
    IReadOnlyList<TripDestinationResponse> Destinations, DateTimeOffset UpdatedAt);

public sealed record TripPlaceResponse(Guid Id, string Name, string Category, double Latitude, double Longitude);

public sealed record ItineraryItemResponse(Guid Id, int Order, string? Notes, TripPlaceResponse Place);

public sealed record TripDayResponse(Guid Id, int DayNumber, DateOnly? Date, IReadOnlyList<ItineraryItemResponse> Items);

public sealed record TripDetailsResponse(
    Guid Id, string Title, DateOnly? StartDate, DateOnly? EndDate, int DayCount, int Travelers,
    IReadOnlyList<TripDestinationResponse> Destinations, IReadOnlyList<TripDayResponse> Days,
    DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);
