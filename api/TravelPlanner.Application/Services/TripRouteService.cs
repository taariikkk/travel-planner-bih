using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Application.Services;

/// <summary>Works out how to get from place to place on one day of a trip.</summary>
public sealed class TripRouteService(ITripRepository trips, IRoutingProvider routing) : ITripRouteService
{
    /// <summary>Up to here a leg is walked unless the traveller chose otherwise. The browser uses the same limit for its first guess.</summary>
    private const double WalkUpToMeters = 1500;
    private const double SamePlaceMeters = 1;
    private const double GapWorthTellingMeters = 300;

    private sealed record Leg(Place From, Place To, TravelMode? Requested, TravelMode Mode, double StraightMeters);

    public async Task<DayRouteResponse?> GetDayRouteAsync(Guid userId, Guid tripId, int dayNumber, CancellationToken cancellationToken)
    {
        var trip = await trips.GetDetailsAsync(tripId, userId, cancellationToken);
        if (trip is null) return null;
        var day = trip.Days.SingleOrDefault(day => day.DayNumber == dayNumber) ?? throw new UnknownTripDayException();

        // In parallel: a day that changes between walking and driving would otherwise add up the waits.
        var parts = await Task.WhenAll(Parts(Legs(day)).Select(part => RouteAsync(part, cancellationToken)));
        return new DayRouteResponse(dayNumber, parts.SelectMany(part => part).ToList());
    }

    private static List<Leg> Legs(TripDay day)
    {
        var stops = day.ItineraryItems.Where(item => item.Place is not null).OrderBy(item => item.Order).ThenBy(item => item.Id).ToList();
        return stops.Zip(stops.Skip(1), (from, to) =>
        {
            var meters = GeoDistance.Meters(Point(from.Place!), Point(to.Place!));
            return new Leg(from.Place!, to.Place!, to.TravelMode, to.TravelMode ?? (meters <= WalkUpToMeters ? TravelMode.Walk : TravelMode.Drive), meters);
        }).ToList();
    }

    /// <summary>Neighbouring legs of one mode go into one request. A leg that goes nowhere needs none and stands alone.</summary>
    private static List<List<Leg>> Parts(List<Leg> legs)
    {
        var parts = new List<List<Leg>>();
        foreach (var leg in legs)
        {
            var last = parts.LastOrDefault();
            if (last is not null && last[0].Mode == leg.Mode && !StaysPut(last[0]) && !StaysPut(leg)) last.Add(leg);
            else parts.Add([leg]);
        }
        return parts;
    }

    private async Task<IReadOnlyList<RouteLegResponse>> RouteAsync(IReadOnlyList<Leg> part, CancellationToken cancellationToken)
    {
        if (StaysPut(part[0])) return [Respond(part[0], new RouteLeg(0, 0, []), 0)];

        var waypoints = part.Select(leg => Point(leg.From)).Append(Point(part[^1].To)).ToList();
        var result = await routing.GetRouteAsync(
            waypoints, part[0].Mode == TravelMode.Walk ? RouteTravelMode.Walking : RouteTravelMode.Driving, cancellationToken);
        if (result.Route is { } route)
            return part.Select((leg, index) => Respond(leg, route.Legs[index], route.SnapDistancesMeters[index + 1])).ToList();
        if (result.Reason == RouteFailureReason.NotRoutable && part.Count > 1)
            // One place without a road fails the whole request, so the others are asked for by themselves.
            return (await Task.WhenAll(part.Select(leg => RouteAsync([leg], cancellationToken)))).SelectMany(legs => legs).ToList();
        return part.Select(leg => Respond(leg, null, 0)).ToList();
    }

    private static RouteLegResponse Respond(Leg leg, RouteLeg? route, double snappedMeters) => new(
        leg.From.Id, leg.To.Id, leg.Requested is { } requested ? TripPresentation.ModeName(requested) : null, TripPresentation.ModeName(leg.Mode),
        route is not null, route?.DistanceMeters, route?.DurationSeconds,
        route is not null && snappedMeters > GapWorthTellingMeters ? Math.Round(snappedMeters) : null,
        // Five decimals are about a metre, and a long drive has thousands of points.
        route?.Geometry.Select(point => new[] { Math.Round(point.Longitude, 5), Math.Round(point.Latitude, 5) }).ToList());

    private static bool StaysPut(Leg leg) => leg.StraightMeters < SamePlaceMeters;

    private static RouteCoordinate Point(Place place) => new(place.Location.Y, place.Location.X);
}
