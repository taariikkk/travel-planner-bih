namespace TravelPlanner.Application.DTOs;

public sealed record TripDestinationResponse(
    Guid Id, string Slug, string Name, string Type, string Region,
    double? Latitude, double? Longitude, string? ImageUrl, ImageAttributionResponse? ImageAttribution);

public sealed record TripSummaryResponse(
    Guid Id, string Title, DateOnly? StartDate, DateOnly? EndDate, int DayCount, int Travelers,
    IReadOnlyList<TripDestinationResponse> Destinations, DateTimeOffset UpdatedAt);

public sealed record TripPlaceResponse(Guid Id, string Name, string Category, double Latitude, double Longitude);

/// <summary>Either <paramref name="Place"/> or <paramref name="Title"/> is set. <paramref name="TravelMode"/> is "walk", "drive" or null.</summary>
public sealed record ItineraryItemResponse(
    Guid Id, int Order, string? Title, TimeOnly? StartTime, int? DurationMinutes, string? TravelMode, string? Notes, TripPlaceResponse? Place);

/// <param name="Type">"hotel", "guesthouse", "hostel", "apartment" or "chalet".</param>
public sealed record TripAccommodationResponse(Guid Id, string Name, string Type, double Latitude, double Longitude);

/// <param name="Accommodation">Where the night after this day is spent; null when it is not chosen.</param>
public sealed record TripDayResponse(
    Guid Id, int DayNumber, DateOnly? Date, TripAccommodationResponse? Accommodation, IReadOnlyList<ItineraryItemResponse> Items);

public sealed record TripDetailsResponse(
    Guid Id, string Title, DateOnly? StartDate, DateOnly? EndDate, int DayCount, int Travelers,
    IReadOnlyList<TripDestinationResponse> Destinations, IReadOnlyList<TripDayResponse> Days,
    DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);
