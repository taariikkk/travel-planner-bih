namespace TravelPlanner.Api.Domain.Entities;

/// <summary>The night after a day of a trip. Without an <paramref name="AccommodationId"/> the traveller has not chosen where to sleep.</summary>
public sealed record TripNight(int DayNumber, Guid? AccommodationId);
