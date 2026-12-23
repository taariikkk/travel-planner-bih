using System.ComponentModel.DataAnnotations;
using NetTopologySuite.Geometries;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Tests.Fakes;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

/// <summary>The day-by-day itinerary through <see cref="TripService"/>: what each request may contain and how it is refused.</summary>
public sealed class TripItineraryServiceTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 10, 0, 0, TimeSpan.Zero);
    private static readonly Guid UserId = Guid.NewGuid();
    private static readonly Guid OtherUserId = Guid.NewGuid();

    private readonly InMemoryTripRepository repository = new();
    private readonly TripService service;

    public TripItineraryServiceTests() => service = new TripService(repository, TimeProvider.System);

    // Each breaks exactly one rule that holds for a place and for a free item alike.
    public static TheoryData<string?, string?, int?, string?> InvalidDetails => new()
    {
        { "12:30:15", null, null, null },
        { null, null, 4, null },
        { null, null, 721, null },
        { null, null, null, new string('n', 501) },
        { null, "bus", null, null },
        { null, "Walk", null, null },
        { null, "", null, null },
    };

    [Fact]
    public async Task AddItem_returns_the_trip_with_the_place_and_its_details()
    {
        var trip = await PlanAsync();
        var bridge = AddPlace("Stari most");

        var details = await service.AddItemAsync(UserId, trip, 2, new AddItineraryItemRequest(
            bridge, null, new TimeOnly(12, 30), 45, "walk", "  Ponijeti vodu ", null), default);

        var day = details!.Days[1];
        var item = Assert.Single(day.Items);
        Assert.Equal((0, null, new TimeOnly(12, 30), 45, "walk", "Ponijeti vodu"),
            (item.Order, item.Title, item.StartTime, item.DurationMinutes, item.TravelMode, item.Notes));
        Assert.Equal(new TripPlaceResponse(bridge, "Stari most", "historic", 43.337, 17.815), item.Place);
        Assert.Empty(details.Days[0].Items);
    }

    [Fact]
    public async Task AddItem_accepts_a_free_item_with_only_a_title()
    {
        var trip = await PlanAsync();

        var details = await service.AddItemAsync(UserId, trip, 1, Free("  Ručak "), default);

        var item = Assert.Single(details!.Days[0].Items);
        Assert.Equal("Ručak", item.Title);
        Assert.Null(item.Place);
        Assert.Null(item.StartTime);
        Assert.Null(item.DurationMinutes);
        Assert.Null(item.TravelMode);
        Assert.Null(item.Notes);
    }

    [Fact]
    public async Task AddItem_inserts_at_the_requested_position()
    {
        var trip = await PlanAsync();
        await AddFreeAsync(trip, 1, "A", "C");

        var details = await service.AddItemAsync(UserId, trip, 1, Free("B", position: 1), default);

        Assert.Equal(["A", "B", "C"], Titles(details!, 1));
        Assert.Equal([0, 1, 2], details!.Days[0].Items.Select(item => item.Order));
    }

    [Fact]
    public async Task AddItem_needs_a_place_or_a_title_but_not_both()
    {
        var trip = await PlanAsync();
        var place = AddPlace("Stari most");

        await RejectsAddAsync(trip, new(null, null, null, null, null, null, null));
        await RejectsAddAsync(trip, new(null, "   ", null, null, null, null, null));
        await RejectsAddAsync(trip, new(place, "Stari most", null, null, null, null, null));
        await RejectsAddAsync(trip, new(null, new string('a', 121), null, null, null, null, null));
        await RejectsAddAsync(trip, new(null, "Ručak", null, null, "walk", null, null));
        await RejectsAddAsync(trip, new(place, null, null, null, null, null, -1));
    }

    [Theory]
    [MemberData(nameof(InvalidDetails))]
    public async Task Adding_and_updating_reject_invalid_details(string? startTime, string? travelMode, int? duration, string? notes)
    {
        var trip = await PlanAsync();
        var place = AddPlace("Stari most");
        var item = (await service.AddItemAsync(UserId, trip, 1, new(place, null, null, null, null, null, null), default))!.Days[0].Items[0];
        var start = startTime is null ? (TimeOnly?)null : TimeOnly.Parse(startTime);

        await RejectsAddAsync(trip, new(place, null, start, duration, travelMode, notes, null));
        await Assert.ThrowsAsync<ValidationException>(() =>
            service.UpdateItemAsync(UserId, trip, item.Id, new(null, start, duration, travelMode, notes), default));
    }

    [Fact]
    public async Task AddItem_accepts_the_boundaries()
    {
        var trip = await PlanAsync();

        await service.AddItemAsync(UserId, trip, 1, new(null, "R", new TimeOnly(0, 0), 5, null, new string('n', 500), null), default);
        var details = await service.AddItemAsync(
            UserId, trip, 1, new(null, new string('a', 120), new TimeOnly(23, 59), 720, null, "   ", null), default);

        Assert.Equal([5, 720], details!.Days[0].Items.Select(item => item.DurationMinutes!.Value));
        Assert.Null(details.Days[0].Items[1].Notes);
    }

    [Fact]
    public async Task AddItem_reports_an_unknown_day_and_an_unknown_place()
    {
        var trip = await PlanAsync();

        await Assert.ThrowsAsync<UnknownTripDayException>(() => service.AddItemAsync(UserId, trip, 0, Free("Ručak"), default));
        await Assert.ThrowsAsync<UnknownTripDayException>(() => service.AddItemAsync(UserId, trip, 4, Free("Ručak"), default));
        await Assert.ThrowsAsync<UnknownPlaceException>(() =>
            service.AddItemAsync(UserId, trip, 1, new(Guid.NewGuid(), null, null, null, null, null, null), default));
        Assert.Empty((await service.GetAsync(UserId, trip, default))!.Days[0].Items);
    }

    [Fact]
    public async Task A_day_stops_at_fifteen_items_but_can_still_be_rearranged()
    {
        var trip = await PlanAsync();
        await AddFreeAsync(trip, 1, Enumerable.Range(0, 15).Select(index => $"{index}").ToArray());
        await AddFreeAsync(trip, 2, "Gost");
        var before = await service.GetAsync(UserId, trip, default);
        var guest = before!.Days[1].Items[0].Id;

        await Assert.ThrowsAsync<ItineraryItemLimitException>(() => service.AddItemAsync(UserId, trip, 1, Free("16."), default));
        await Assert.ThrowsAsync<ItineraryItemLimitException>(() => service.MoveItemAsync(UserId, trip, guest, new(1, null), default));
        var moved = await service.MoveItemAsync(UserId, trip, before.Days[0].Items[0].Id, new(1, 14), default);

        Assert.Equal("0", Titles(moved!, 1)[14]);
        Assert.Equal(["Gost"], Titles(moved!, 2));
    }

    [Fact]
    public async Task UpdateItem_replaces_every_detail()
    {
        var trip = await PlanAsync();
        var place = AddPlace("Stari most");
        await service.AddItemAsync(UserId, trip, 1, new(place, null, new TimeOnly(9, 0), 45, "drive", "Karte", null), default);
        var item = (await service.AddItemAsync(UserId, trip, 1, Free("Ručak"), default))!.Days[0].Items;

        await service.UpdateItemAsync(UserId, trip, item[0].Id, new(null, null, 90, null, null), default);
        var details = await service.UpdateItemAsync(UserId, trip, item[1].Id, new(" Večera ", new TimeOnly(19, 0), null, null, null), default);

        var items = details!.Days[0].Items;
        Assert.Equal((null, 90, null, null), (items[0].StartTime, items[0].DurationMinutes, items[0].TravelMode, items[0].Notes));
        Assert.Equal(place, items[0].Place!.Id);
        Assert.Equal(("Večera", new TimeOnly(19, 0)), (items[1].Title, items[1].StartTime));
    }

    [Fact]
    public async Task UpdateItem_keeps_a_place_untitled_and_a_free_item_titled()
    {
        var trip = await PlanAsync();
        await service.AddItemAsync(UserId, trip, 1, new(AddPlace("Stari most"), null, null, null, null, null, null), default);
        var items = (await service.AddItemAsync(UserId, trip, 1, Free("Ručak"), default))!.Days[0].Items;

        await RejectsUpdateAsync(trip, items[0].Id, new("Most", null, null, null, null));
        await RejectsUpdateAsync(trip, items[1].Id, new(null, null, null, null, null));
        await RejectsUpdateAsync(trip, items[1].Id, new(new string('a', 121), null, null, null, null));
        await RejectsUpdateAsync(trip, items[1].Id, new("Ručak", null, null, "walk", null));
    }

    [Fact]
    public async Task RemoveItem_closes_the_gap()
    {
        var trip = await PlanAsync();
        var items = (await AddFreeAsync(trip, 1, "A", "B", "C")).Days[0].Items;

        var details = await service.RemoveItemAsync(UserId, trip, items[1].Id, default);

        Assert.Equal(["A", "C"], Titles(details!, 1));
        Assert.Equal([0, 1], details!.Days[0].Items.Select(item => item.Order));
    }

    [Fact]
    public async Task MoveItem_moves_within_a_day_and_to_another()
    {
        var trip = await PlanAsync();
        var items = (await AddFreeAsync(trip, 1, "A", "B", "C")).Days[0].Items;
        await AddFreeAsync(trip, 2, "X");

        var within = await service.MoveItemAsync(UserId, trip, items[0].Id, new(1, 2), default);
        Assert.Equal(["B", "C", "A"], Titles(within!, 1));

        var across = await service.MoveItemAsync(UserId, trip, items[0].Id, new(2, 0), default);
        Assert.Equal(["B", "C"], Titles(across!, 1));
        Assert.Equal(["A", "X"], Titles(across!, 2));
    }

    [Fact]
    public async Task MoveItem_needs_a_known_day()
    {
        var trip = await PlanAsync();
        var item = (await AddFreeAsync(trip, 1, "A")).Days[0].Items[0];

        await Assert.ThrowsAsync<ValidationException>(() => service.MoveItemAsync(UserId, trip, item.Id, new(null, 0), default));
        await Assert.ThrowsAsync<ValidationException>(() => service.MoveItemAsync(UserId, trip, item.Id, new(1, -1), default));
        await Assert.ThrowsAsync<UnknownTripDayException>(() => service.MoveItemAsync(UserId, trip, item.Id, new(4, null), default));
    }

    [Fact]
    public async Task ReorderDay_applies_the_given_order()
    {
        var trip = await PlanAsync();
        var items = (await AddFreeAsync(trip, 1, "A", "B", "C")).Days[0].Items;

        var details = await service.ReorderDayAsync(UserId, trip, 1, new([items[2].Id, items[0].Id, items[1].Id]), default);

        Assert.Equal(["C", "A", "B"], Titles(details!, 1));
    }

    [Fact]
    public async Task ReorderDay_needs_ids_without_duplicates_and_a_known_day()
    {
        var trip = await PlanAsync();
        var item = (await AddFreeAsync(trip, 1, "A")).Days[0].Items[0].Id;

        await Assert.ThrowsAsync<ValidationException>(() => service.ReorderDayAsync(UserId, trip, 1, new(null), default));
        await Assert.ThrowsAsync<ValidationException>(() => service.ReorderDayAsync(UserId, trip, 1, new([item, item]), default));
        await Assert.ThrowsAsync<UnknownTripDayException>(() => service.ReorderDayAsync(UserId, trip, 4, new([item]), default));
    }

    [Fact]
    public async Task A_request_that_describes_an_older_day_is_stale()
    {
        var trip = await PlanAsync();
        var items = (await AddFreeAsync(trip, 1, "A", "B")).Days[0].Items;
        var writes = repository.Writes;

        await IsStaleAsync(() => service.AddItemAsync(UserId, trip, 1, Free("C", position: 3), default));
        await IsStaleAsync(() => service.MoveItemAsync(UserId, trip, items[0].Id, new(1, 2), default));
        await IsStaleAsync(() => service.MoveItemAsync(UserId, trip, items[0].Id, new(2, 1), default));
        await IsStaleAsync(() => service.ReorderDayAsync(UserId, trip, 1, new([items[1].Id]), default));
        await IsStaleAsync(() => service.ReorderDayAsync(UserId, trip, 1, new([items[1].Id, Guid.NewGuid()]), default));

        Assert.Equal(["A", "B"], Titles((await service.GetAsync(UserId, trip, default))!, 1));
        Assert.Equal(writes, repository.Writes);
    }

    [Fact]
    public async Task An_item_of_another_trip_is_unknown()
    {
        var trip = await PlanAsync();
        var elsewhere = (await AddFreeAsync(await PlanAsync(), 1, "A")).Days[0].Items[0].Id;

        await Assert.ThrowsAsync<UnknownItineraryItemException>(() =>
            service.UpdateItemAsync(UserId, trip, elsewhere, new("B", null, null, null, null), default));
        await Assert.ThrowsAsync<UnknownItineraryItemException>(() => service.RemoveItemAsync(UserId, trip, elsewhere, default));
        await Assert.ThrowsAsync<UnknownItineraryItemException>(() => service.MoveItemAsync(UserId, trip, elsewhere, new(1, null), default));
    }

    [Fact]
    public async Task Another_users_trip_is_not_found_and_stays_untouched()
    {
        var trip = await PlanAsync();
        var item = (await AddFreeAsync(trip, 1, "A")).Days[0].Items[0].Id;
        var writes = repository.Writes;

        Assert.Null(await service.AddItemAsync(OtherUserId, trip, 1, Free("B"), default));
        Assert.Null(await service.UpdateItemAsync(OtherUserId, trip, item, new("B", null, null, null, null), default));
        Assert.Null(await service.RemoveItemAsync(OtherUserId, trip, item, default));
        Assert.Null(await service.MoveItemAsync(OtherUserId, trip, item, new(2, null), default));
        Assert.Null(await service.ReorderDayAsync(OtherUserId, trip, 1, new([item]), default));

        Assert.Equal(writes, repository.Writes);
    }

    private static AddItineraryItemRequest Free(string title, int? position = null) => new(null, title, null, null, null, null, position);

    private static List<string?> Titles(TripDetailsResponse trip, int dayNumber) =>
        trip.Days[dayNumber - 1].Items.Select(item => item.Title).ToList();

    private static Task IsStaleAsync(Func<Task> action) => Assert.ThrowsAsync<StaleItineraryException>(action);

    private Task RejectsAddAsync(Guid trip, AddItineraryItemRequest request) =>
        Assert.ThrowsAsync<ValidationException>(() => service.AddItemAsync(UserId, trip, 1, request, default));

    private Task RejectsUpdateAsync(Guid trip, Guid item, UpdateItineraryItemRequest request) =>
        Assert.ThrowsAsync<ValidationException>(() => service.UpdateItemAsync(UserId, trip, item, request, default));

    private async Task<Guid> PlanAsync() =>
        (await service.CreateAsync(UserId, new CreateTripRequest("Hercegovina", null, 3, 2, []), default)).Id;

    private async Task<TripDetailsResponse> AddFreeAsync(Guid trip, int dayNumber, params string[] titles)
    {
        foreach (var title in titles)
            repository.Stored(trip).AddItem(dayNumber, null, new ItineraryItemDetails(Title: title), position: null, Now);
        return (await service.GetAsync(UserId, trip, default))!;
    }

    private Guid AddPlace(string name)
    {
        var place = new Place { Id = Guid.NewGuid(), Name = name, Category = "historic", Location = new Point(17.815, 43.337) { SRID = 4326 } };
        repository.Places[place.Id] = place;
        return place.Id;
    }
}
