namespace TravelPlanner.Api.Domain.Entities;

/// <summary>
/// What the traveller can edit on an itinerary item. Only a fixed <paramref name="StartTime"/> and a chosen
/// duration are stored; null means the schedule works it out. A null <paramref name="TravelMode"/> is automatic.
/// </summary>
/// <param name="Title">The name of a free item ("Ručak"); null for an item with a place.</param>
public sealed record ItineraryItemDetails(
    string? Title = null,
    TimeOnly? StartTime = null,
    int? DurationMinutes = null,
    TravelMode? TravelMode = null,
    string? Notes = null);
