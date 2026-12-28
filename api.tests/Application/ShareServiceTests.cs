using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Tests.Fakes;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

public sealed class ShareServiceTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 28, 10, 0, 0, TimeSpan.Zero);
    private static readonly Guid UserId = Guid.NewGuid();
    private static readonly Guid OtherUserId = Guid.NewGuid();

    private readonly InMemoryTripRepository trips = new();
    private readonly InMemoryShareLinkRepository links;
    private readonly ShareService service;

    public ShareServiceTests()
    {
        links = new InMemoryShareLinkRepository(trips);
        service = new ShareService(links, new Clock());
    }

    [Fact]
    public async Task A_trip_has_no_link_until_the_owner_makes_one()
    {
        var trip = await PlanAsync();

        Assert.Equal(new TripSharing(null), await service.GetAsync(UserId, trip.Id, default));

        var made = await service.ShareAsync(UserId, trip.Id, default);

        Assert.Equal(Now, made!.CreatedAt);
        Assert.Equal(new TripSharing(made), await service.GetAsync(UserId, trip.Id, default));
    }

    [Fact]
    public async Task Sharing_again_gives_the_same_link()
    {
        var trip = await PlanAsync();

        var first = await service.ShareAsync(UserId, trip.Id, default);

        Assert.Equal(first, await service.ShareAsync(UserId, trip.Id, default));
    }

    [Fact]
    public async Task The_request_that_comes_second_gets_the_link_of_the_first()
    {
        var trip = await PlanAsync();
        ShareLinkResponse? first = null;
        links.BeforeNextAdd = async () => first = await service.ShareAsync(UserId, trip.Id, default);

        var second = await service.ShareAsync(UserId, trip.Id, default);

        Assert.NotNull(first);
        Assert.Equal(first, second);
    }

    [Fact]
    public async Task A_trip_deleted_while_it_is_being_shared_is_missing()
    {
        var trip = await PlanAsync();
        links.BeforeNextAdd = () => trips.DeleteAsync(trip.Id, UserId, default);

        Assert.Null(await service.ShareAsync(UserId, trip.Id, default));
    }

    [Fact]
    public async Task After_the_link_is_turned_off_it_opens_nothing_and_a_new_one_is_another()
    {
        var trip = await PlanAsync();
        var old = (await service.ShareAsync(UserId, trip.Id, default))!.Token;
        Assert.NotNull(await service.OpenAsync(old, default));

        Assert.True(await service.StopAsync(UserId, trip.Id, default));
        Assert.True(await service.StopAsync(UserId, trip.Id, default));

        Assert.Null(await service.OpenAsync(old, default));
        var next = (await service.ShareAsync(UserId, trip.Id, default))!.Token;
        Assert.NotEqual(old, next);
        Assert.Null(await service.OpenAsync(old, default));
    }

    [Fact]
    public async Task Another_users_trip_is_missing_and_keeps_its_link()
    {
        var trip = await PlanAsync();
        var link = await service.ShareAsync(UserId, trip.Id, default);

        Assert.Null(await service.GetAsync(OtherUserId, trip.Id, default));
        Assert.Null(await service.ShareAsync(OtherUserId, trip.Id, default));
        Assert.False(await service.StopAsync(OtherUserId, trip.Id, default));

        Assert.Equal(new TripSharing(link), await service.GetAsync(UserId, trip.Id, default));
    }

    [Theory]
    [InlineData("")]
    [InlineData("short")]
    [InlineData("abcdefghijklmnopqrst'-")]
    public async Task What_is_not_a_token_never_reaches_the_database(string token)
    {
        Assert.Null(await service.OpenAsync(token, default));
        Assert.Equal(0, links.TokenLookups);
    }

    [Fact]
    public async Task The_shared_trip_shows_the_plan_day_by_day()
    {
        var mostar = new Destination
        {
            Id = Guid.NewGuid(), Slug = "mostar", Name = "Mostar", Latitude = 43.3438, Longitude = 17.8078, IsDestination = true,
            ImageUrl = "https://images.example/mostar.jpg", ImageAuthor = "Author", ImageLicense = "CC BY-SA 4.0",
        };
        trips.Destinations.Add(mostar.Id, mostar);
        var bridge = new Place { Id = Guid.NewGuid(), Name = "Stari most", Category = "historic", Location = new(17.815, 43.3373) { SRID = 4326 } };
        trips.Places.Add(bridge.Id, bridge);
        var stay = trips.AddAccommodation("Motel Neretva", 43.34, 17.81);
        var trip = Trip.Plan(UserId, "Zima u Mostaru", new DateOnly(2027, 1, 8), 2, 3, [mostar.Id], Now);
        await trips.AddAsync(trip, default);
        trip.AddItem(1, bridge.Id, new ItineraryItemDetails(StartTime: new TimeOnly(10, 30), DurationMinutes: 45, Notes: "Kod 4711"), null, Now);
        trip.AddItem(1, null, new ItineraryItemDetails("Ručak"), null, Now);
        trip.SetNights([new TripNight(1, stay)], Now);

        var shared = await OpenAsync(trip);

        Assert.Equal(
            ("Zima u Mostaru", new DateOnly(2027, 1, 8), new DateOnly(2027, 1, 9), 2, 3),
            (shared.Title, shared.StartDate, shared.EndDate, shared.DayCount, shared.Travelers));
        var destination = Assert.Single(shared.Destinations);
        Assert.Equal(("mostar", "Mostar", 43.3438, 17.8078), (destination.Slug, destination.Name, destination.Latitude, destination.Longitude));
        // A photo without its full credit is not shown.
        Assert.Null(destination.ImageUrl);
        Assert.Equal([1, 2], shared.Days.Select(day => day.DayNumber));
        Assert.Equal(new SharedStayResponse("Motel Neretva", "hotel", 43.34, 17.81), shared.Days[0].Accommodation);
        Assert.Equal(
            [
                new SharedItemResponse(null, new TimeOnly(10, 30), 45, new SharedPlaceResponse("Stari most", "historic", 43.3373, 17.815)),
                new SharedItemResponse("Ručak", null, null, null),
            ],
            shared.Days[0].Items);
        Assert.Empty(shared.Days[1].Items);
    }

    private async Task<SharedTripResponse> OpenAsync(Trip trip) =>
        (await service.OpenAsync((await service.ShareAsync(UserId, trip.Id, default))!.Token, default))!;

    private async Task<Trip> PlanAsync()
    {
        var trip = Trip.Plan(UserId, "Trip", null, 3, 2, [], Now);
        await trips.AddAsync(trip, default);
        return trip;
    }

    private sealed class Clock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Now;
    }
}
