using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Application.Services;

/// <summary>Works out how to get through one day of a trip: from where the last night was spent, over its places, to where this one is.</summary>
public sealed class TripRouteService(ITripRepository trips, IRoutingProvider routing) : ITripRouteService
{
    /// <summary>Up to here a leg is walked unless the traveller chose otherwise. The browser uses the same limit for its first guess.</summary>
    private const double WalkUpToMeters = 1500;
    private const double SamePlaceMeters = 1;
    private const double GapWorthTellingMeters = 300;

    /// <param name="Requested">How the traveller chose to get here. An accommodation has no such choice.</param>
    private sealed record Stop(Guid Id, RouteCoordinate Point, TravelMode? Requested);

    private sealed record Leg(Stop From, Stop To, TravelMode Mode, double StraightMeters);

    public async Task<DayRouteResponse?> GetDayRouteAsync(Guid userId, Guid tripId, int dayNumber, CancellationToken cancellationToken)
    {
        var trip = await trips.GetDetailsAsync(tripId, userId, cancellationToken);
        if (trip is null) return null;
        var day = trip.FindDay(dayNumber) ?? throw new UnknownTripDayException();
        var lastNight = trip.FindDay(dayNumber - 1)?.Accommodation;

        // In parallel: a day that changes between walking and driving would otherwise add up the waits.
        var parts = await Task.WhenAll(Parts(Legs(lastNight, day)).Select(part => RouteAsync(part, cancellationToken)));
        return new DayRouteResponse(dayNumber, parts.SelectMany(part => part).ToList());
    }

    private static List<Leg> Legs(Accommodation? lastNight, TripDay day)
    {
        var places = day.ItineraryItems.Where(item => item.Place is not null).OrderBy(item => item.Order).ThenBy(item => item.Id)
            .Select(item => new Stop(item.Place!.Id, new(item.Place.Location.Y, item.Place.Location.X), item.TravelMode)).ToList();
        // A day without places that ends where it began goes nowhere.
        if (places.Count == 0 && lastNight?.Id == day.Accommodation?.Id) return [];

        List<Stop> stops = [.. Stay(lastNight), .. places, .. Stay(day.Accommodation)];
        return stops.Zip(stops.Skip(1), (from, to) =>
        {
            var meters = GeoDistance.Meters(from.Point, to.Point);
            return new Leg(from, to, to.Requested ?? (meters <= WalkUpToMeters ? TravelMode.Walk : TravelMode.Drive), meters);
        }).ToList();
    }

    private static IEnumerable<Stop> Stay(Accommodation? accommodation) =>
        accommodation is null ? [] : [new Stop(accommodation.Id, new(accommodation.Location.Y, accommodation.Location.X), Requested: null)];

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

        var waypoints = part.Select(leg => leg.From.Point).Append(part[^1].To.Point).ToList();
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
        leg.From.Id, leg.To.Id, leg.To.Requested is { } requested ? TripPresentation.ModeName(requested) : null, TripPresentation.ModeName(leg.Mode),
        route is not null, route?.DistanceMeters, route?.DurationSeconds,
        route is not null && snappedMeters > GapWorthTellingMeters ? Math.Round(snappedMeters) : null,
        // Five decimals are about a metre, and a long drive has thousands of points.
        route?.Geometry.Select(point => new[] { Math.Round(point.Longitude, 5), Math.Round(point.Latitude, 5) }).ToList());

    private static bool StaysPut(Leg leg) => leg.StraightMeters < SamePlaceMeters;
}
