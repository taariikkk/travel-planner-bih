using NetTopologySuite.Geometries;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Tests.Fakes;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

/// <summary>The route of one day: which legs it has, how each is travelled and what happens when a part of it fails.</summary>
public sealed class TripRouteServiceTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 25, 10, 0, 0, TimeSpan.Zero);
    private static readonly Guid UserId = Guid.NewGuid();

    private readonly InMemoryTripRepository repository = new();
    private readonly FakeRoutingProvider routing = new();
    private readonly TripRouteService service;
    private readonly Guid tripId;

    public TripRouteServiceTests()
    {
        service = new TripRouteService(repository, routing);
        var trip = Trip.Plan(UserId, "Hercegovina", null, 2, 2, [], Now);
        repository.AddAsync(trip, default).GetAwaiter().GetResult();
        tripId = trip.Id;
    }

    [Fact]
    public async Task Legs_join_the_places_in_order_and_skip_free_items()
    {
        var (bridge, bazaar, museum) = (Place(43.3370), Place(43.3380), Place(43.3390));
        Add(museum);
        Add(null, title: "Ručak", position: 0);
        Add(bazaar, position: 0);
        Add(bridge, position: 0);

        var route = await DayRouteAsync();

        Assert.Equal(1, route.DayNumber);
        Assert.Equal([(bridge, bazaar), (bazaar, museum)], route.Legs.Select(leg => (leg.FromPlaceId, leg.ToPlaceId)));
        Assert.All(route.Legs, leg => Assert.Equal((true, 1000, 600, null), (leg.Available, leg.DistanceMeters, leg.DurationSeconds, leg.GapMeters)));
        var call = Assert.Single(routing.Calls);
        Assert.Equal([43.3370, 43.3380, 43.3390], call.Waypoints.Select(point => point.Latitude));
    }

    [Fact]
    public async Task Geometry_is_longitude_first_and_rounded_to_a_metre()
    {
        Add(Place(43.33700123));
        Add(Place(43.33800987));

        var leg = Assert.Single((await DayRouteAsync()).Legs);

        Assert.Equal([[17.815, 43.337], [17.815, 43.33801]], leg.Geometry!);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    public async Task A_day_without_two_places_has_no_legs_and_asks_for_no_route(int places)
    {
        for (var index = 0; index < places; index++) Add(Place(43.337));
        Add(null, title: "Kafa");

        Assert.Empty((await DayRouteAsync()).Legs);
        Assert.Empty(routing.Calls);
    }

    [Theory]
    [InlineData(0.0134, "walk", RouteTravelMode.Walking)] // about 1,490 m
    [InlineData(0.0136, "drive", RouteTravelMode.Driving)] // about 1,512 m
    public async Task Without_a_choice_a_leg_is_walked_up_to_a_kilometre_and_a_half(double latitudes, string expected, RouteTravelMode asked)
    {
        Add(Place(43.337));
        Add(Place(43.337 + latitudes));

        var leg = Assert.Single((await DayRouteAsync()).Legs);

        Assert.Equal((null, expected), (leg.RequestedMode, leg.TravelMode));
        Assert.Equal(asked, Assert.Single(routing.Calls).Mode);
    }

    [Fact]
    public async Task The_travellers_choice_goes_before_the_distance()
    {
        Add(Place(43.337));
        Add(Place(43.338), TravelMode.Drive);

        var leg = Assert.Single((await DayRouteAsync()).Legs);

        Assert.Equal(("drive", "drive"), (leg.RequestedMode, leg.TravelMode));
    }

    [Fact]
    public async Task Neighbouring_legs_of_one_mode_share_a_request()
    {
        Add(Place(43.3370));
        Add(Place(43.3380));
        Add(Place(43.3390));
        Add(Place(43.4390));
        Add(Place(43.4400));

        var route = await DayRouteAsync();

        Assert.Equal(["walk", "walk", "drive", "walk"], route.Legs.Select(leg => leg.TravelMode));
        Assert.Equal([(2, RouteTravelMode.Driving), (2, RouteTravelMode.Walking), (3, RouteTravelMode.Walking)],
            routing.Calls.Select(call => (call.Waypoints.Count, call.Mode)).OrderBy(call => call));
    }

    [Fact]
    public async Task The_same_place_twice_in_a_row_needs_no_route()
    {
        var bridge = Place(43.337);
        Add(bridge);
        Add(bridge, TravelMode.Drive);
        Add(Place(43.338));

        var route = await DayRouteAsync();

        Assert.Equal((true, "drive", 0, 0), (route.Legs[0].Available, route.Legs[0].TravelMode, route.Legs[0].DistanceMeters, route.Legs[0].DurationSeconds));
        Assert.True(route.Legs[1].Available);
        Assert.Equal(2, Assert.Single(routing.Calls).Waypoints.Count);
    }

    [Fact]
    public async Task One_part_that_fails_leaves_the_others()
    {
        Add(Place(43.3370));
        Add(Place(43.3380));
        Add(Place(43.4390));
        routing.Answer = call => call.Mode == RouteTravelMode.Walking
            ? RouteResult.Failure(RouteFailureReason.Unavailable, "down")
            : FakeRoutingProvider.Route(call);

        var route = await DayRouteAsync();

        Assert.Equal([false, true], route.Legs.Select(leg => leg.Available));
        Assert.Equal((null, null, null, null), (route.Legs[0].DistanceMeters, route.Legs[0].DurationSeconds, route.Legs[0].GapMeters, route.Legs[0].Geometry));
        Assert.Equal("walk", route.Legs[0].TravelMode);
        Assert.Equal(2, routing.Calls.Count);
    }

    [Fact]
    public async Task A_place_no_road_leads_to_costs_only_its_own_legs()
    {
        Add(Place(43.3370));
        Add(Place(43.3380));
        Add(Place(43.3390));
        routing.Answer = call => call.Waypoints.Any(point => point.Latitude == 43.3390)
            ? RouteResult.Failure(RouteFailureReason.NotRoutable, "no road")
            : FakeRoutingProvider.Route(call);

        var route = await DayRouteAsync();

        Assert.Equal([true, false], route.Legs.Select(leg => leg.Available));
        // The whole walk first, then each leg by itself.
        Assert.Equal([3, 2, 2], routing.Calls.Select(call => call.Waypoints.Count));
    }

    [Theory]
    [InlineData(300, null)]
    [InlineData(412.4, 412d)]
    public async Task The_gap_from_the_road_to_the_place_is_told_only_when_it_is_long(double snapped, double? expected)
    {
        Add(Place(43.337));
        Add(Place(43.338));
        routing.Answer = call => FakeRoutingProvider.Route(call, snapped);

        Assert.Equal(expected, Assert.Single((await DayRouteAsync()).Legs).GapMeters);
    }

    [Fact]
    public async Task Each_leg_tells_the_gap_at_its_own_end()
    {
        Add(Place(43.337));
        Add(Place(43.338));
        Add(Place(43.339));
        routing.Answer = call => FakeRoutingProvider.Route(call) is { Route: { } route }
            ? RouteResult.Success(route with { SnapDistancesMeters = [900, 412, 0] })
            : throw new InvalidOperationException();

        Assert.Equal([412d, null], (await DayRouteAsync()).Legs.Select(leg => leg.GapMeters));
    }

    [Fact]
    public async Task Another_users_trip_is_unknown_and_so_is_a_day_past_the_last()
    {
        Assert.Null(await service.GetDayRouteAsync(Guid.NewGuid(), tripId, 1, default));
        Assert.Null(await service.GetDayRouteAsync(UserId, Guid.NewGuid(), 1, default));
        await Assert.ThrowsAsync<UnknownTripDayException>(() => service.GetDayRouteAsync(UserId, tripId, 3, default));
        await Assert.ThrowsAsync<UnknownTripDayException>(() => service.GetDayRouteAsync(UserId, tripId, 0, default));
    }

    private async Task<DayRouteResponse> DayRouteAsync() => (await service.GetDayRouteAsync(UserId, tripId, 1, default))!;

    private Guid Place(double latitude)
    {
        var place = new Place { Id = Guid.NewGuid(), Name = "Place", Category = "historic", Location = new Point(17.815, latitude) { SRID = 4326 } };
        repository.Places[place.Id] = place;
        return place.Id;
    }

    private void Add(Guid? place, TravelMode? mode = null, string? title = null, int? position = null) =>
        repository.Stored(tripId).AddItem(1, place, new ItineraryItemDetails(Title: title, TravelMode: mode), position, Now);
}
