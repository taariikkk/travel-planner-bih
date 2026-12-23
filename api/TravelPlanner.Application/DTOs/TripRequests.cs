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
