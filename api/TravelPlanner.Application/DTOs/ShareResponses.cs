namespace TravelPlanner.Application.DTOs;

/// <param name="Token">Opens the trip for whoever has it, so it goes only to the owner and into no log.</param>
public sealed record ShareLinkResponse(string Token, DateTimeOffset CreatedAt);

/// <summary>Whether a trip is shared; <paramref name="Link"/> is null while it is not.</summary>
public sealed record TripSharing(ShareLinkResponse? Link);

/// <summary>
/// What a trip shows to a stranger with its link. The owner cannot know who passed the link on, so there are no notes, no
/// money, no name of the owner and no ids. Whatever is added here can be seen by anyone.
/// </summary>
public sealed record SharedTripResponse(
    string Title, DateOnly? StartDate, DateOnly? EndDate, int DayCount, int Travelers,
    IReadOnlyList<SharedDestinationResponse> Destinations, IReadOnlyList<SharedDayResponse> Days);

public sealed record SharedDestinationResponse(
    string Slug, string Name, double? Latitude, double? Longitude, string? ImageUrl, ImageAttributionResponse? ImageAttribution);

/// <param name="Accommodation">Where the night after this day is spent; null when it is not chosen.</param>
public sealed record SharedDayResponse(
    int DayNumber, DateOnly? Date, SharedStayResponse? Accommodation, IReadOnlyList<SharedItemResponse> Items);

/// <param name="Type">"hotel", "guesthouse", "hostel", "apartment" or "chalet".</param>
public sealed record SharedStayResponse(string Name, string Type, double Latitude, double Longitude);

/// <summary>Either <paramref name="Place"/> or <paramref name="Title"/> is set.</summary>
public sealed record SharedItemResponse(string? Title, TimeOnly? StartTime, int? DurationMinutes, SharedPlaceResponse? Place);

public sealed record SharedPlaceResponse(string Name, string Category, double Latitude, double Longitude);
