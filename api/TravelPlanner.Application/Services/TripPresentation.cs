using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Services;

/// <summary>Maps a loaded trip to its responses: destinations by position, days by number, items by order.</summary>
internal static class TripPresentation
{
    public static TripSummaryResponse ToSummary(Trip trip) =>
        new(trip.Id, trip.Title, trip.StartDate, trip.EndDate, trip.DayCount, trip.Travelers, Destinations(trip), trip.UpdatedAt);

    public static TripDetailsResponse ToDetails(Trip trip) =>
        new(trip.Id, trip.Title, trip.StartDate, trip.EndDate, trip.DayCount, trip.Travelers, Destinations(trip),
            trip.Days.OrderBy(day => day.DayNumber).Select(ToDay).ToList(), trip.CreatedAt, trip.UpdatedAt);

    private static List<TripDestinationResponse> Destinations(Trip trip) =>
        trip.Destinations.OrderBy(link => link.Position).Select(link => ToDestination(link.Destination)).ToList();

    private static TripDestinationResponse ToDestination(Destination destination)
    {
        // A photo without complete attribution is never shown, so both stay null together.
        var attribution = DestinationPresentation.ImageAttribution(destination);
        return new(destination.Id, destination.Slug, destination.Name, destination.Type, destination.Region,
            destination.Latitude, destination.Longitude, attribution is null ? null : destination.ImageUrl, attribution);
    }

    private static TripDayResponse ToDay(TripDay day) =>
        new(day.Id, day.DayNumber, day.Date, day.ItineraryItems.OrderBy(item => item.Order).Select(ToItem).ToList());

    private static ItineraryItemResponse ToItem(ItineraryItem item) =>
        new(item.Id, item.Order, item.Notes,
            new TripPlaceResponse(item.Place.Id, item.Place.Name, item.Place.Category, item.Place.Location.Y, item.Place.Location.X));
}
