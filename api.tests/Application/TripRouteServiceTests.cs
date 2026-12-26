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
        var trip = Trip.Plan(UserId, "Hercegovina", null, 3, 2, [], Now);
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
        Assert.Equal([(bridge, bazaar), (bazaar, museum)], Ends(route));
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

    [Fact]
    public async Task A_day_starts_where_the_last_night_was_and_ends_where_this_one_is()
    {
        var (bridge, bazaar) = (Place(43.3370), Place(43.3380));
        var (first, second) = (Stay(43.3360), Stay(43.3390));
        Nights((1, first), (2, second));
        foreach (var day in new[] { 1, 2, 3 })
        {
            Add(bridge, day: day);
            Add(bazaar, day: day);
        }

        // The first day has no night before it, and the last one goes nowhere to sleep.
        Assert.Equal([(bridge, bazaar), (bazaar, first)], Ends(await DayRouteAsync(1)));
        Assert.Equal([(first, bridge), (bridge, bazaar), (bazaar, second)], Ends(await DayRouteAsync(2)));
        Assert.Equal([(second, bridge), (bridge, bazaar)], Ends(await DayRouteAsync(3)));
        // One walk is still one request, so the stay costs nothing extra.
        Assert.Equal([3, 4, 3], routing.Calls.Select(call => call.Waypoints.Count));
    }

    [Fact]
    public async Task The_way_to_the_first_place_is_travelled_as_chosen_for_it_and_the_way_back_by_distance()
    {
        Nights((1, Stay(43.3360)), (2, Stay(43.4400)));
        Add(Place(43.3370), TravelMode.Drive, day: 2);

        var route = await DayRouteAsync(2);

        Assert.Equal([("drive", "drive"), (null, "drive")], route.Legs.Select(leg => (leg.RequestedMode, leg.TravelMode)));
        Nights((2, Stay(43.3380)));
        Assert.Equal([("drive", "drive"), (null, "walk")], (await DayRouteAsync(2)).Legs.Select(leg => (leg.RequestedMode, leg.TravelMode)));
    }

    [Fact]
    public async Task A_free_item_before_the_first_place_does_not_hide_the_way_to_it()
    {
        var (stay, bridge) = (Stay(43.3360), Place(43.3370));
        Nights((1, stay), (2, stay));
        Add(null, title: "Doručak", day: 2);
        Add(bridge, day: 2);
        Add(null, title: "Večera", day: 2);

        Assert.Equal([(stay, bridge), (bridge, stay)], Ends(await DayRouteAsync(2)));
    }

    [Fact]
    public async Task A_day_without_places_goes_only_from_one_hotel_to_another()
    {
        var (first, second) = (Stay(43.3360), Stay(43.8590));
        Nights((1, first), (2, first), (3, second));
        Add(null, title: "Odmor", day: 2);

        Assert.Empty((await DayRouteAsync(1)).Legs);
        Assert.Empty((await DayRouteAsync(2)).Legs);
        Assert.Empty(routing.Calls);

        var moving = await DayRouteAsync(3);
        Assert.Equal([(first, second)], Ends(moving));
        Assert.Equal((null, "drive"), (moving.Legs[0].RequestedMode, moving.Legs[0].TravelMode));
    }

    [Fact]
    public async Task A_hotel_that_is_no_longer_offered_still_starts_the_day()
    {
        var (stay, bridge) = (repository.AddAccommodation("Hotel Europe", 43.3360, 17.815, isActive: false), Place(43.3370));
        Nights((1, stay));
        Add(bridge, day: 2);

        Assert.Equal([(stay, bridge)], Ends(await DayRouteAsync(2)));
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
        await Assert.ThrowsAsync<UnknownTripDayException>(() => service.GetDayRouteAsync(UserId, tripId, 4, default));
        await Assert.ThrowsAsync<UnknownTripDayException>(() => service.GetDayRouteAsync(UserId, tripId, 0, default));
    }

    private async Task<DayRouteResponse> DayRouteAsync(int day = 1) => (await service.GetDayRouteAsync(UserId, tripId, day, default))!;

    private static IEnumerable<(Guid, Guid)> Ends(DayRouteResponse route) => route.Legs.Select(leg => (leg.FromId, leg.ToId));

    private Guid Stay(double latitude) => repository.AddAccommodation("Hotel", latitude, 17.815);

    private void Nights(params (int Day, Guid Stay)[] nights) =>
        repository.Stored(tripId).SetNights(nights.Select(night => new TripNight(night.Day, night.Stay)).ToList(), Now);

    private Guid Place(double latitude)
    {
        var place = new Place { Id = Guid.NewGuid(), Name = "Place", Category = "historic", Location = new Point(17.815, latitude) { SRID = 4326 } };
        repository.Places[place.Id] = place;
        return place.Id;
    }

    private void Add(Guid? place, TravelMode? mode = null, string? title = null, int? position = null, int day = 1) =>
        repository.Stored(tripId).AddItem(day, place, new ItineraryItemDetails(Title: title, TravelMode: mode), position, Now);
}
