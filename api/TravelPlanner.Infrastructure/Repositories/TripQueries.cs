using Microsoft.EntityFrameworkCore;
using TravelPlanner.Api.Domain.Entities;

namespace TravelPlanner.Infrastructure.Repositories;

internal static class TripQueries
{
    /// <summary>Read-only, with everything a page shows of a trip: destinations and days with their items, places and accommodation.</summary>
    public static IQueryable<Trip> WithDetails(this IQueryable<Trip> trips) =>
        trips
            .AsNoTracking()
            .AsSplitQuery()
            .Include(trip => trip.Destinations).ThenInclude(link => link.Destination)
            .Include(trip => trip.Days).ThenInclude(day => day.ItineraryItems).ThenInclude(item => item.Place)
            .Include(trip => trip.Days).ThenInclude(day => day.Accommodation);
}
