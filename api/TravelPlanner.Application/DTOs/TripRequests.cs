namespace TravelPlanner.Application.DTOs;

/// <summary>A new trip. The server derives the end date from <paramref name="StartDate"/> and <paramref name="DayCount"/>.</summary>
public sealed record CreateTripRequest(string? Title, DateOnly? StartDate, int DayCount, int Travelers, IReadOnlyList<Guid>? DestinationIds);

/// <summary>
/// The whole trip as it should be. <paramref name="DestinationIds"/> is required (empty clears the list), and
/// <paramref name="RemovePlannedDays"/> confirms dropping days that still have itinerary items.
/// </summary>
public sealed record UpdateTripRequest(
    string? Title, DateOnly? StartDate, int DayCount, int Travelers, IReadOnlyList<Guid>? DestinationIds, bool RemovePlannedDays);

public sealed record AddTripDestinationRequest(Guid? DestinationId);

/// <summary>
/// A new item: a place, or a free item with only a <paramref name="Title"/>. <paramref name="TravelMode"/> is "walk",
/// "drive" or null (by distance), and <paramref name="Position"/> is 0-based (null: at the end of the day).
/// </summary>
public sealed record AddItineraryItemRequest(
    Guid? PlaceId, string? Title, TimeOnly? StartTime, int? DurationMinutes, string? TravelMode, string? Notes, int? Position);

/// <summary>The item as it should be: a detail that is left out is cleared. Only a free item has a <paramref name="Title"/>.</summary>
public sealed record UpdateItineraryItemRequest(
    string? Title, TimeOnly? StartTime, int? DurationMinutes, string? TravelMode, string? Notes);

/// <summary><paramref name="Position"/> is the item's place in the day after the move (0-based, null: at the end).</summary>
public sealed record MoveItineraryItemRequest(int? DayNumber, int? Position);

/// <summary>Where to sleep on the named nights. Nights that are not named stay as they are.</summary>
public sealed record SetTripNightsRequest(IReadOnlyList<SetTripNightRequest>? Nights);

/// <summary>The night after day <paramref name="DayNumber"/>; without an <paramref name="AccommodationId"/> the night is cleared.</summary>
public sealed record SetTripNightRequest(int? DayNumber, Guid? AccommodationId);

/// <summary>Every item of the day, in the order it should have.</summary>
public sealed record ReorderDayRequest(IReadOnlyList<Guid>? ItemIds);
