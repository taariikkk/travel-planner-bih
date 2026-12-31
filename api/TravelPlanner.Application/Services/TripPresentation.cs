using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Services;

/// <summary>Maps a loaded trip to its responses: destinations by position, days by number, items by order.</summary>
internal static class TripPresentation
{
    internal const string Walk = "walk";
    internal const string Drive = "drive";

    public static TripSummaryResponse ToSummary(Trip trip) =>
        new(trip.Id, trip.Title, trip.StartDate, trip.EndDate, trip.DayCount, trip.Travelers, Destinations(trip), trip.UpdatedAt);

    public static TripDetailsResponse ToDetails(Trip trip) =>
        new(trip.Id, trip.Title, trip.StartDate, trip.EndDate, trip.DayCount, trip.Travelers, Destinations(trip),
            trip.Days.OrderBy(day => day.DayNumber).Select(ToDay).ToList(), trip.CreatedAt, trip.UpdatedAt);

    /// <summary>For anyone with the link: every field is chosen here by hand, so nothing private comes along with a new one.</summary>
    public static SharedTripResponse ToShared(Trip trip) =>
        new(trip.Title, trip.StartDate, trip.EndDate, trip.DayCount, trip.Travelers,
            Destinations(trip).Select(destination => new SharedDestinationResponse(
                destination.Slug, destination.Name, destination.Latitude, destination.Longitude, destination.ImageUrl, destination.ImageAttribution)).ToList(),
            trip.Days.OrderBy(day => day.DayNumber).Select(ToDay).Select(day => new SharedDayResponse(
                day.DayNumber, day.Date,
                day.Accommodation is { } stay ? new SharedStayResponse(stay.Name, stay.Type, stay.Latitude, stay.Longitude) : null,
                day.Items.Select(item => new SharedItemResponse(
                    item.Title, item.StartTime, item.DurationMinutes,
                    item.Place is { } place ? new SharedPlaceResponse(place.Name, place.Category, place.Latitude, place.Longitude) : null)).ToList())).ToList());

    /// <summary>The mode as the API writes it.</summary>
    internal static string ModeName(TravelMode mode) => mode == TravelMode.Walk ? Walk : Drive;

    /// <summary>The destination whose photo stands for the trip; null when it has none.</summary>
    public static TripDestinationResponse? FirstDestination(Trip trip) => Destinations(trip).FirstOrDefault();

    // Two destinations added at the same moment share a position until the next change of the trip; the id keeps them in one order.
    private static List<TripDestinationResponse> Destinations(Trip trip) =>
        trip.Destinations.OrderBy(link => link.Position).ThenBy(link => link.DestinationId).Select(link => ToDestination(link.Destination)).ToList();

    private static TripDestinationResponse ToDestination(Destination destination)
    {
        // A photo without complete attribution is never shown, so both stay null together.
        var attribution = DestinationPresentation.ImageAttribution(destination);
        return new(destination.Id, destination.Slug, destination.Name, destination.Type, destination.Region,
            destination.Latitude, destination.Longitude, attribution is null ? null : destination.ImageUrl, attribution);
    }

    private static TripDayResponse ToDay(TripDay day) =>
        new(day.Id, day.DayNumber, day.Date,
            day.Accommodation is { } stay
                ? new TripAccommodationResponse(stay.Id, stay.Name, AccommodationTypes.NameOf(stay.Type), stay.Location.Y, stay.Location.X)
                : null,
            day.ItineraryItems.OrderBy(item => item.Order).ThenBy(item => item.Id).Select(ToItem).ToList());

    private static ItineraryItemResponse ToItem(ItineraryItem item) =>
        new(item.Id, item.Order, item.Title, item.StartTime, item.DurationMinutes,
            item.TravelMode is { } mode ? ModeName(mode) : null, item.Notes,
            item.Place is { } place ? new TripPlaceResponse(place.Id, place.Name, place.Category, place.Location.Y, place.Location.X) : null);
}
