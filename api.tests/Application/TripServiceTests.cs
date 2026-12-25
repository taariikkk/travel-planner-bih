using System.ComponentModel.DataAnnotations;
using NetTopologySuite.Geometries;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Tests.Fakes;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

public sealed class TripServiceTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 10, 0, 0, TimeSpan.Zero);
    private static readonly Guid UserId = Guid.NewGuid();
    private static readonly Guid OtherUserId = Guid.NewGuid();

    private readonly InMemoryTripRepository repository = new();
    private readonly Clock clock = new();
    private readonly TripService service;
    private readonly Guid sarajevo;
    private readonly Guid mostar;

    public TripServiceTests()
    {
        service = new TripService(repository, clock);
        sarajevo = AddDestination("sarajevo");
        mostar = AddDestination("mostar");
    }

    // (title, startDate, dayCount, travelers, destinationIds): each breaks exactly one rule.
    public static TheoryData<string?, DateOnly?, int, int, Guid[]> InvalidInput
    {
        get
        {
            var duplicate = Guid.NewGuid();
            return new()
            {
                { null, null, 3, 2, [] },
                { "  ", null, 3, 2, [] },
                { new string('a', 101), null, 3, 2, [] },
                { "Trip", null, 0, 2, [] },
                { "Trip", null, 31, 2, [] },
                { "Trip", null, 3, 0, [] },
                { "Trip", null, 3, 21, [] },
                { "Trip", new DateOnly(1999, 12, 31), 3, 2, [] },
                { "Trip", new DateOnly(2031, 12, 24), 3, 2, [] },
                { "Trip", null, 3, 2, Enumerable.Range(0, 11).Select(_ => Guid.NewGuid()).ToArray() },
                { "Trip", null, 3, 2, [duplicate, duplicate] },
            };
        }
    }

    public static TheoryData<string, DateOnly?, int, int> BoundaryInput => new()
    {
        { "T", null, 1, 1 },
        { new string('a', 100), null, 30, 20 },
        { "Trip", new DateOnly(2000, 1, 1), 3, 2 },
        { "Trip", new DateOnly(2031, 12, 23), 3, 2 },
    };

    [Fact]
    public async Task Create_returns_details_with_generated_days()
    {
        var details = await service.CreateAsync(UserId, Create("  Hercegovina ", destinationIds: [mostar, sarajevo]), default);

        Assert.Equal("Hercegovina", details.Title);
        Assert.Null(details.StartDate);
        Assert.Null(details.EndDate);
        Assert.Equal(3, details.DayCount);
        Assert.Equal(2, details.Travelers);
        Assert.Equal([1, 2, 3], details.Days.Select(day => day.DayNumber));
        Assert.All(details.Days, day => Assert.Null(day.Date));
        Assert.All(details.Days, day => Assert.Empty(day.Items));
        Assert.Equal(["mostar", "sarajevo"], details.Destinations.Select(destination => destination.Slug));
        Assert.Equal(Now, details.CreatedAt);
        Assert.Equal(Now, details.UpdatedAt);
        Assert.Equal(details.Id, Assert.Single(await service.ListAsync(UserId, default)).Id);
    }

    [Fact]
    public async Task Create_with_a_start_date_derives_the_end_date()
    {
        var details = await service.CreateAsync(UserId, Create(startDate: new DateOnly(2027, 5, 12), dayCount: 3), default);

        Assert.Equal(new DateOnly(2027, 5, 14), details.EndDate);
        Assert.Equal([new DateOnly(2027, 5, 12), new DateOnly(2027, 5, 13), new DateOnly(2027, 5, 14)], details.Days.Select(day => day.Date));
    }

    [Theory]
    [MemberData(nameof(InvalidInput))]
    public async Task Create_rejects_invalid_input(string? title, DateOnly? startDate, int dayCount, int travelers, Guid[] destinationIds)
    {
        await Assert.ThrowsAsync<ValidationException>(() =>
            service.CreateAsync(UserId, new CreateTripRequest(title, startDate, dayCount, travelers, destinationIds), default));

        Assert.Equal(0, repository.Writes);
    }

    [Theory]
    [MemberData(nameof(InvalidInput))]
    public async Task Update_rejects_invalid_input(string? title, DateOnly? startDate, int dayCount, int travelers, Guid[] destinationIds)
    {
        var trip = await service.CreateAsync(UserId, Create(), default);

        await Assert.ThrowsAsync<ValidationException>(() =>
            service.UpdateAsync(UserId, trip.Id, new UpdateTripRequest(title, startDate, dayCount, travelers, destinationIds, false), default));

        Assert.Equal("Hercegovina", (await service.GetAsync(UserId, trip.Id, default))!.Title);
    }

    [Theory]
    [MemberData(nameof(BoundaryInput))]
    public async Task Create_accepts_the_boundaries(string title, DateOnly? startDate, int dayCount, int travelers)
    {
        var details = await service.CreateAsync(UserId, new CreateTripRequest(title, startDate, dayCount, travelers, []), default);

        Assert.Equal(dayCount, details.Days.Count);
        Assert.Equal(startDate, details.StartDate);
    }

    [Fact]
    public async Task Create_accepts_ten_known_destinations()
    {
        var destinationIds = Enumerable.Range(0, 10).Select(index => AddDestination($"destination-{index}")).ToArray();

        var details = await service.CreateAsync(UserId, Create(destinationIds: destinationIds), default);

        Assert.Equal(10, details.Destinations.Count);
    }

    [Fact]
    public async Task Create_rejects_unknown_and_non_destination_ids()
    {
        var stadium = AddDestination("stadion", isDestination: false);

        await Assert.ThrowsAsync<UnknownDestinationException>(() =>
            service.CreateAsync(UserId, Create(destinationIds: [sarajevo, Guid.NewGuid()]), default));
        await Assert.ThrowsAsync<UnknownDestinationException>(() =>
            service.CreateAsync(UserId, Create(destinationIds: [stadium]), default));

        Assert.Empty(await service.ListAsync(UserId, default));
    }

    [Fact]
    public async Task Create_stops_at_fifty_trips()
    {
        for (var index = 0; index < 50; index++)
            await service.CreateAsync(UserId, Create($"Trip {index}"), default);

        await Assert.ThrowsAsync<TripLimitReachedException>(() => service.CreateAsync(UserId, Create("Trip 51"), default));

        Assert.Equal(50, (await service.ListAsync(UserId, default)).Count);
        Assert.NotNull(await service.CreateAsync(OtherUserId, Create(), default));
    }

    [Fact]
    public async Task Get_update_delete_and_add_return_nothing_for_another_users_trip()
    {
        var trip = await service.CreateAsync(UserId, Create(destinationIds: [sarajevo]), default);

        Assert.Null(await service.GetAsync(OtherUserId, trip.Id, default));
        Assert.Null(await service.UpdateAsync(OtherUserId, trip.Id, Update("Taken over", destinationIds: []), default));
        Assert.Null(await service.AddDestinationAsync(OtherUserId, trip.Id, new AddTripDestinationRequest(mostar), default));
        Assert.False(await service.DeleteAsync(OtherUserId, trip.Id, default));
        Assert.Empty(await service.ListAsync(OtherUserId, default));

        var unchanged = await service.GetAsync(UserId, trip.Id, default);
        Assert.Equal("Hercegovina", unchanged!.Title);
        Assert.Equal(["sarajevo"], unchanged.Destinations.Select(destination => destination.Slug));

        Assert.True(await service.DeleteAsync(UserId, trip.Id, default));
        Assert.Null(await service.GetAsync(UserId, trip.Id, default));
    }

    [Fact]
    public async Task Update_changes_details_dates_and_destination_order()
    {
        var trip = await service.CreateAsync(UserId, Create(destinationIds: [sarajevo, mostar]), default);
        clock.UtcNow = Now.AddHours(1);

        var updated = await service.UpdateAsync(UserId, trip.Id,
            Update(" Jug ", new DateOnly(2027, 6, 1), dayCount: 4, travelers: 3, destinationIds: [mostar, sarajevo]), default);

        Assert.NotNull(updated);
        Assert.Equal("Jug", updated.Title);
        Assert.Equal(3, updated.Travelers);
        Assert.Equal(new DateOnly(2027, 6, 4), updated.EndDate);
        Assert.Equal([1, 2, 3, 4], updated.Days.Select(day => day.DayNumber));
        Assert.Equal(["mostar", "sarajevo"], updated.Destinations.Select(destination => destination.Slug));
        Assert.Equal(Now, updated.CreatedAt);
        Assert.Equal(Now.AddHours(1), updated.UpdatedAt);
        Assert.Equal(2, repository.Writes);
    }

    [Fact]
    public async Task Update_requires_permission_to_remove_planned_days()
    {
        var trip = await service.CreateAsync(UserId, Create(dayCount: 3), default);
        AddItem(trip.Id, dayNumber: 2);
        AddItem(trip.Id, dayNumber: 3);
        AddItem(trip.Id, dayNumber: 3);

        var exception = await Assert.ThrowsAsync<PlannedDaysWouldBeRemovedException>(() =>
            service.UpdateAsync(UserId, trip.Id, Update(dayCount: 2, destinationIds: []), default));
        Assert.Equal(2, exception.ItemCount);
        Assert.Equal(3, (await service.GetAsync(UserId, trip.Id, default))!.Days.Count);

        var updated = await service.UpdateAsync(UserId, trip.Id, Update(dayCount: 2, destinationIds: [], removePlannedDays: true), default);

        Assert.Equal([1, 2], updated!.Days.Select(day => day.DayNumber));
        var item = Assert.Single(updated.Days[1].Items);
        Assert.Equal("Planned place", item.Place!.Name);
        Assert.Equal(43.85, item.Place.Latitude);
        Assert.Equal(18.41, item.Place.Longitude);
    }

    [Fact]
    public async Task Update_requires_destination_ids()
    {
        var trip = await service.CreateAsync(UserId, Create(destinationIds: [sarajevo]), default);

        await Assert.ThrowsAsync<ValidationException>(() =>
            service.UpdateAsync(UserId, trip.Id, new UpdateTripRequest("Trip", null, 3, 2, null, false), default));
        var cleared = await service.UpdateAsync(UserId, trip.Id, Update(destinationIds: []), default);

        Assert.Empty(cleared!.Destinations);
    }

    [Fact]
    public async Task Update_rejects_a_new_unknown_destination_but_keeps_one_already_on_the_trip()
    {
        var trip = await service.CreateAsync(UserId, Create(destinationIds: [sarajevo]), default);
        repository.Destinations[sarajevo].IsDestination = false;

        await Assert.ThrowsAsync<UnknownDestinationException>(() =>
            service.UpdateAsync(UserId, trip.Id, Update(destinationIds: [sarajevo, Guid.NewGuid()]), default));
        var renamed = await service.UpdateAsync(UserId, trip.Id, Update("Renamed", destinationIds: [sarajevo]), default);

        Assert.Equal("Renamed", renamed!.Title);
        Assert.Equal(["sarajevo"], renamed.Destinations.Select(destination => destination.Slug));
    }

    [Fact]
    public async Task AddDestination_is_idempotent_and_enforces_ten()
    {
        var trip = await service.CreateAsync(UserId, Create(destinationIds: [sarajevo]), default);

        var added = await service.AddDestinationAsync(UserId, trip.Id, new AddTripDestinationRequest(mostar), default);
        var writes = repository.Writes;
        var again = await service.AddDestinationAsync(UserId, trip.Id, new AddTripDestinationRequest(mostar), default);

        Assert.Equal(["sarajevo", "mostar"], added!.Destinations.Select(destination => destination.Slug));
        Assert.Equal(["sarajevo", "mostar"], again!.Destinations.Select(destination => destination.Slug));
        Assert.Equal(writes, repository.Writes);
        await Assert.ThrowsAsync<ValidationException>(() =>
            service.AddDestinationAsync(UserId, trip.Id, new AddTripDestinationRequest(null), default));
        await Assert.ThrowsAsync<UnknownDestinationException>(() =>
            service.AddDestinationAsync(UserId, trip.Id, new AddTripDestinationRequest(Guid.NewGuid()), default));

        for (var index = 0; index < 8; index++)
            await service.AddDestinationAsync(UserId, trip.Id, new AddTripDestinationRequest(AddDestination($"extra-{index}")), default);

        await Assert.ThrowsAsync<TripDestinationLimitException>(() =>
            service.AddDestinationAsync(UserId, trip.Id, new AddTripDestinationRequest(AddDestination("eleventh")), default));
        var full = await service.AddDestinationAsync(UserId, trip.Id, new AddTripDestinationRequest(mostar), default);
        Assert.Equal(10, full!.Destinations.Count);
    }

    [Fact]
    public async Task AddDestination_that_another_request_added_first_returns_the_trip()
    {
        var trip = await service.CreateAsync(UserId, Create(destinationIds: [sarajevo]), default);
        repository.NextSaveLosesTo = () => repository.Stored(trip.Id).SetDestinations([sarajevo, mostar], Now);

        var details = await service.AddDestinationAsync(UserId, trip.Id, new AddTripDestinationRequest(mostar), default);

        Assert.Equal(["sarajevo", "mostar"], details!.Destinations.Select(destination => destination.Slug));
    }

    [Fact]
    public async Task AddDestination_that_lost_to_another_change_is_stale_and_to_a_deleted_trip_not_found()
    {
        var trip = await service.CreateAsync(UserId, Create(destinationIds: [sarajevo]), default);

        repository.NextSaveLosesTo = () => repository.Stored(trip.Id).SetDestinations([sarajevo], Now);
        await Assert.ThrowsAsync<StaleItineraryException>(() =>
            service.AddDestinationAsync(UserId, trip.Id, new AddTripDestinationRequest(mostar), default));

        repository.NextSaveLosesTo = () => repository.DeleteAsync(trip.Id, UserId, default);
        Assert.Null(await service.AddDestinationAsync(UserId, trip.Id, new AddTripDestinationRequest(mostar), default));
    }

    [Fact]
    public async Task Destinations_that_share_a_position_keep_one_order()
    {
        Guid[] added = [mostar, AddDestination("trebinje"), AddDestination("jajce")];
        var trip = await service.CreateAsync(UserId, Create(destinationIds: [sarajevo, .. added.OrderDescending()]), default);
        // Requests that each add a destination at the same moment all give it the same position. The domain never does,
        // so the test writes it the way EF Core loads it.
        var position = typeof(TripDestination).GetProperty(nameof(TripDestination.Position))!;
        foreach (var link in repository.Stored(trip.Id).Destinations.Where(link => link.DestinationId != sarajevo))
            position.SetValue(link, 1);

        var details = await service.GetAsync(UserId, trip.Id, default);

        Assert.Equal([sarajevo, .. added.Order()], details!.Destinations.Select(destination => destination.Id));
    }

    [Fact]
    public async Task Details_hide_images_without_full_attribution()
    {
        var uncredited = AddDestination("bez-kredita");
        repository.Destinations[uncredited].ImageUrl = "https://upload.wikimedia.org/uncredited.jpg";
        var credited = AddDestination("sa-kreditom");
        var destination = repository.Destinations[credited];
        destination.ImageUrl = "https://upload.wikimedia.org/credited.jpg";
        destination.ImageAuthor = "Author";
        destination.ImageLicense = "CC BY-SA 4.0";
        destination.ImageSourceUrl = "https://commons.wikimedia.org/wiki/File:Credited.jpg";

        var details = await service.CreateAsync(UserId, Create(destinationIds: [uncredited, credited]), default);

        Assert.Null(details.Destinations[0].ImageUrl);
        Assert.Null(details.Destinations[0].ImageAttribution);
        Assert.Equal("https://upload.wikimedia.org/credited.jpg", details.Destinations[1].ImageUrl);
        Assert.Equal("Author", details.Destinations[1].ImageAttribution!.Author);
        var summary = Assert.Single(await service.ListAsync(UserId, default));
        Assert.Null(summary.Destinations[0].ImageUrl);
        Assert.NotNull(summary.Destinations[1].ImageUrl);
    }

    private static CreateTripRequest Create(
        string? title = "Hercegovina", DateOnly? startDate = null, int dayCount = 3, int travelers = 2, IReadOnlyList<Guid>? destinationIds = null) =>
        new(title, startDate, dayCount, travelers, destinationIds ?? []);

    private static UpdateTripRequest Update(
        string? title = "Hercegovina", DateOnly? startDate = null, int dayCount = 3, int travelers = 2,
        IReadOnlyList<Guid>? destinationIds = null, bool removePlannedDays = false) =>
        new(title, startDate, dayCount, travelers, destinationIds, removePlannedDays);

    private Guid AddDestination(string slug, bool isDestination = true)
    {
        var destination = new Destination
        {
            Id = Guid.NewGuid(), Slug = slug, Name = slug, Type = "grad", Region = "Federacija BiH",
            Latitude = 43.85, Longitude = 18.41, IsDestination = isDestination,
        };
        repository.Destinations[destination.Id] = destination;
        return destination.Id;
    }

    private void AddItem(Guid tripId, int dayNumber) =>
        repository.Stored(tripId).AddItem(dayNumber, AddPlace("Planned place"), new ItineraryItemDetails(), position: null, Now);

    private Guid AddPlace(string name)
    {
        var place = new Place { Id = Guid.NewGuid(), Name = name, Category = "museum", Location = new Point(18.41, 43.85) { SRID = 4326 } };
        repository.Places[place.Id] = place;
        return place.Id;
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset UtcNow { get; set; } = Now;
        public override DateTimeOffset GetUtcNow() => UtcNow;
    }
}
