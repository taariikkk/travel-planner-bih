using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using NetTopologySuite.Geometries;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Tests.Fakes;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using Xunit;

namespace TravelPlanner.Api.Tests.WebAPI;

public sealed class TripEndpointsTests
{
    [Fact]
    public async Task Trip_endpoints_require_authentication()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        var id = Guid.NewGuid();

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/trips")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/trips", NewTrip())).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync($"/api/trips/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PutAsJsonAsync($"/api/trips/{id}", Edit())).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.DeleteAsync($"/api/trips/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync($"/api/trips/{id}/destinations", new { destinationId = Guid.NewGuid() })).StatusCode);
        foreach (var request in ItineraryRequests(id, Guid.NewGuid()))
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.SendAsync(request)).StatusCode);
    }

    [Fact]
    public async Task Create_returns_created_with_location_and_days()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var mostar = factory.KnownDestination();

        var response = await client.PostAsJsonAsync("/api/trips", NewTrip(dayCount: 3, destinationIds: [mostar]));
        var created = await response.Content.ReadFromJsonAsync<TripDetailsResponse>();

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.NotNull(created);
        Assert.Equal($"/api/trips/{created.Id}", response.Headers.Location!.OriginalString);
        Assert.Equal(3, created.DayCount);
        Assert.Equal(created.DayCount, created.Days.Count);
        Assert.Equal(mostar, Assert.Single(created.Destinations).Id);
        var fetched = await client.GetFromJsonAsync<TripDetailsResponse>(response.Headers.Location);
        Assert.Equal(created.Id, fetched!.Id);
    }

    [Fact]
    public async Task Create_with_an_empty_or_malformed_body_returns_bad_request()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var trip = await CreateAsync(client, NewTrip());

        var empty = await client.PostAsync("/api/trips", Json(""));
        var missingTitle = await client.PostAsync("/api/trips", Json("{}"));
        var impossibleDate = await client.PostAsync("/api/trips", Json("""{"title":"Trip","startDate":"2027-02-30","dayCount":3,"travelers":2,"destinationIds":[]}"""));
        var emptyUpdate = await client.PutAsync($"/api/trips/{trip.Id}", Json(""));
        var impossibleUpdate = await client.PutAsync($"/api/trips/{trip.Id}", Json("""{"title":"Trip","startDate":"2027-02-30","dayCount":3,"travelers":2,"destinationIds":[]}"""));
        var emptyDestination = await client.PostAsync($"/api/trips/{trip.Id}/destinations", Json(""));

        Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, missingTitle.StatusCode);
        Assert.Equal("A trip title is required.", (await ReadJsonAsync(missingTitle)).GetProperty("message").GetString());
        Assert.Equal(HttpStatusCode.BadRequest, impossibleDate.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, emptyUpdate.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, impossibleUpdate.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, emptyDestination.StatusCode);
        Assert.Single(await client.GetFromJsonAsync<TripSummaryResponse[]>("/api/trips") ?? []);
    }

    [Fact]
    public async Task List_returns_only_the_callers_trips()
    {
        using var factory = new ApiFactory();
        using var firstClient = await factory.SignedInClientAsync("first@example.com");
        using var secondClient = await factory.SignedInClientAsync("second@example.com");
        await CreateAsync(firstClient, NewTrip("First"));
        await CreateAsync(secondClient, NewTrip("Second"));

        var trips = await firstClient.GetFromJsonAsync<TripSummaryResponse[]>("/api/trips");

        Assert.Equal("First", Assert.Single(trips!).Title);
    }

    [Fact]
    public async Task Another_users_trip_looks_like_an_unknown_id()
    {
        using var factory = new ApiFactory();
        using var ownerClient = await factory.SignedInClientAsync("owner@example.com");
        using var otherClient = await factory.SignedInClientAsync("other@example.com");
        var trip = await CreateAsync(ownerClient, NewTrip());
        var destination = factory.KnownDestination();

        // 404, not 403: the response must not reveal that the id exists.
        Assert.Equal(HttpStatusCode.NotFound, (await otherClient.GetAsync($"/api/trips/{trip.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await otherClient.PutAsJsonAsync($"/api/trips/{trip.Id}", Edit("Taken over"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await otherClient.DeleteAsync($"/api/trips/{trip.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await otherClient.PostAsJsonAsync($"/api/trips/{trip.Id}/destinations", new { destinationId = destination })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ownerClient.GetAsync($"/api/trips/{Guid.NewGuid()}")).StatusCode);

        Assert.Equal("Hercegovina", (await ownerClient.GetFromJsonAsync<TripDetailsResponse>($"/api/trips/{trip.Id}"))!.Title);
        Assert.Equal(HttpStatusCode.NoContent, (await ownerClient.DeleteAsync($"/api/trips/{trip.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ownerClient.GetAsync($"/api/trips/{trip.Id}")).StatusCode);
    }

    [Fact]
    public async Task Unknown_destination_returns_not_found()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var trip = await CreateAsync(client, NewTrip());

        var create = await client.PostAsJsonAsync("/api/trips", NewTrip(destinationIds: [Guid.NewGuid()]));
        var add = await client.PostAsJsonAsync($"/api/trips/{trip.Id}/destinations", new { destinationId = Guid.NewGuid() });

        Assert.Equal(HttpStatusCode.NotFound, create.StatusCode);
        var createBody = await ReadJsonAsync(create);
        Assert.Equal("Destination was not found.", createBody.GetProperty("message").GetString());
        Assert.Equal(HttpStatusCode.NotFound, add.StatusCode);
        // The code tells it from a missing trip, which another choice of trip would solve.
        Assert.Equal("destination-not-found", createBody.GetProperty("code").GetString());
        Assert.Equal("destination-not-found", (await ReadJsonAsync(add)).GetProperty("code").GetString());
        var missingTrip = await client.PostAsJsonAsync($"/api/trips/{Guid.NewGuid()}/destinations", new { destinationId = factory.KnownDestination() });
        Assert.False((await ReadJsonAsync(missingTrip)).TryGetProperty("code", out _));
    }

    [Fact]
    public async Task Shortening_over_planned_days_returns_conflict_with_item_count()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var trip = await CreateAsync(client, NewTrip(dayCount: 2));
        await client.PostAsJsonAsync($"/api/trips/{trip.Id}/days/2/items", new { placeId = factory.KnownPlace() });

        var refused = await client.PutAsJsonAsync($"/api/trips/{trip.Id}", Edit(dayCount: 1));
        var body = await ReadJsonAsync(refused);
        var confirmed = await client.PutAsJsonAsync($"/api/trips/{trip.Id}", Edit(dayCount: 1, removePlannedDays: true));

        Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode);
        Assert.Equal("planned-days", body.GetProperty("code").GetString());
        Assert.Equal(1, body.GetProperty("itemCount").GetInt32());
        Assert.False(string.IsNullOrWhiteSpace(body.GetProperty("message").GetString()));
        Assert.Equal(HttpStatusCode.OK, confirmed.StatusCode);
        Assert.Single((await confirmed.Content.ReadFromJsonAsync<TripDetailsResponse>())!.Days);
    }

    [Fact]
    public async Task Adding_a_destination_twice_is_idempotent()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var trip = await CreateAsync(client, NewTrip());
        var destination = factory.KnownDestination();

        var first = await client.PostAsJsonAsync($"/api/trips/{trip.Id}/destinations", new { destinationId = destination });
        var second = await client.PostAsJsonAsync($"/api/trips/{trip.Id}/destinations", new { destinationId = destination });

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        Assert.Equal(destination, Assert.Single((await second.Content.ReadFromJsonAsync<TripDetailsResponse>())!.Destinations).Id);
    }

    [Fact]
    public async Task Eleventh_destination_returns_conflict()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var destinationIds = Enumerable.Range(0, 10).Select(_ => factory.KnownDestination()).ToArray();
        var trip = await CreateAsync(client, NewTrip(destinationIds: destinationIds));

        var response = await client.PostAsJsonAsync($"/api/trips/{trip.Id}/destinations", new { destinationId = factory.KnownDestination() });

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("destination-limit", (await ReadJsonAsync(response)).GetProperty("code").GetString());
    }

    [Fact]
    public async Task Fifty_first_trip_returns_conflict()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        for (var index = 0; index < 50; index++)
            await CreateAsync(client, NewTrip($"Trip {index}"));

        var response = await client.PostAsJsonAsync("/api/trips", NewTrip("Trip 51"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("trip-limit", (await ReadJsonAsync(response)).GetProperty("code").GetString());
    }

    [Fact]
    public async Task Itinerary_items_are_added_changed_moved_ordered_and_removed()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var trip = await CreateAsync(client, NewTrip());
        var root = $"/api/trips/{trip.Id}";

        // Raw JSON, as the browser sends it: a time input gives "12:30".
        var added = await client.PostAsync($"{root}/days/1/items", Json(
            $$"""{"placeId":"{{factory.KnownPlace()}}","startTime":"12:30","durationMinutes":45,"travelMode":"walk","notes":"Karte"}"""));
        var place = (await ReadJsonAsync(added)).GetProperty("days")[0].GetProperty("items")[0];
        Assert.Equal(HttpStatusCode.OK, added.StatusCode);
        Assert.Equal("12:30:00", place.GetProperty("startTime").GetString());
        Assert.Equal(45, place.GetProperty("durationMinutes").GetInt32());
        Assert.Equal("walk", place.GetProperty("travelMode").GetString());
        Assert.Equal("Karte", place.GetProperty("notes").GetString());
        Assert.Equal(JsonValueKind.Null, place.GetProperty("title").ValueKind);
        Assert.Equal("Stari most", place.GetProperty("place").GetProperty("name").GetString());

        var lunch = (await OkTripAsync(client.PostAsJsonAsync($"{root}/days/1/items", new { title = "Ručak", position = 0 }))).Days[0].Items[0];
        Assert.Equal(("Ručak", null), (lunch.Title, lunch.Place));

        var updated = await OkTripAsync(client.PutAsJsonAsync($"{root}/items/{lunch.Id}", new { title = "Večera", durationMinutes = 90 }));
        Assert.Equal(("Večera", 90), (updated.Days[0].Items[0].Title, updated.Days[0].Items[0].DurationMinutes));

        var ids = updated.Days[0].Items.Select(item => item.Id).Reverse().ToArray();
        var ordered = await OkTripAsync(client.PutAsJsonAsync($"{root}/days/1/order", new { itemIds = ids }));
        Assert.Equal(ids, ordered.Days[0].Items.Select(item => item.Id));

        var moved = await OkTripAsync(client.PostAsJsonAsync($"{root}/items/{lunch.Id}/move", new { dayNumber = 3 }));
        Assert.Equal(lunch.Id, Assert.Single(moved.Days[2].Items).Id);
        Assert.Single(moved.Days[0].Items);

        var removed = await OkTripAsync(client.DeleteAsync($"{root}/items/{lunch.Id}"));
        Assert.Empty(removed.Days[2].Items);
        Assert.Equal(1, (await client.GetFromJsonAsync<TripDetailsResponse>(root))!.Days.Sum(day => day.Items.Count));
    }

    [Fact]
    public async Task Nights_are_set_and_cleared_and_come_with_the_trip()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var trip = await CreateAsync(client, NewTrip());
        var root = $"/api/trips/{trip.Id}";
        var hotel = factory.KnownAccommodation();

        var set = await client.PutAsync($"{root}/nights", Json(
            $$"""{"nights":[{"dayNumber":1,"accommodationId":"{{hotel}}"},{"dayNumber":2,"accommodationId":"{{hotel}}"}]}"""));
        var days = (await ReadJsonAsync(set)).GetProperty("days");
        Assert.Equal(HttpStatusCode.OK, set.StatusCode);
        var stay = days[0].GetProperty("accommodation");
        Assert.Equal((hotel, "Hotel Europe", "hotel"),
            (stay.GetProperty("id").GetGuid(), stay.GetProperty("name").GetString(), stay.GetProperty("type").GetString()));
        Assert.Equal((43.8593, 18.4297), (stay.GetProperty("latitude").GetDouble(), stay.GetProperty("longitude").GetDouble()));
        Assert.Equal(JsonValueKind.Null, days[2].GetProperty("accommodation").ValueKind);

        await OkTripAsync(client.PutAsync($"{root}/nights", Json("""{"nights":[{"dayNumber":1,"accommodationId":null}]}""")));
        var read = await client.GetFromJsonAsync<TripDetailsResponse>(root);
        Assert.Equal([null, hotel, null], read!.Days.Select(day => day.Accommodation?.Id));
    }

    [Fact]
    public async Task Itinerary_requests_with_an_empty_or_malformed_body_return_bad_request()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var trip = await CreateAsync(client, NewTrip());
        var item = (await OkTripAsync(client.PostAsJsonAsync($"/api/trips/{trip.Id}/days/1/items", new { title = "Ručak" }))).Days[0].Items[0].Id;

        foreach (var body in new[] { "", "{}", """{"title":"Ručak","startTime":"25:00","dayNumber":"x","itemIds":["x"],"nights":[{"dayNumber":"x"}]}""" })
        {
            foreach (var request in ItineraryRequests(trip.Id, item).Where(request => request.Content is not null))
            {
                request.Content = Json(body);
                Assert.Equal(HttpStatusCode.BadRequest, (await client.SendAsync(request)).StatusCode);
            }
        }

        var message = await client.PostAsJsonAsync($"/api/trips/{trip.Id}/days/1/items", new { title = "Ručak", durationMinutes = 4 });
        Assert.Equal("A duration is 5 to 720 minutes.", (await ReadJsonAsync(message)).GetProperty("message").GetString());
    }

    [Fact]
    public async Task The_itinerary_of_another_users_trip_looks_like_an_unknown_id()
    {
        using var factory = new ApiFactory();
        using var ownerClient = await factory.SignedInClientAsync("owner@example.com");
        using var otherClient = await factory.SignedInClientAsync("other@example.com");
        var trip = await CreateAsync(ownerClient, NewTrip());
        var item = (await OkTripAsync(ownerClient.PostAsJsonAsync($"/api/trips/{trip.Id}/days/1/items", new { title = "Ručak" }))).Days[0].Items[0].Id;

        foreach (var request in ItineraryRequests(trip.Id, item))
        {
            var response = await otherClient.SendAsync(request);
            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
            // No code: exactly what a trip that does not exist answers.
            Assert.False((await ReadJsonAsync(response)).TryGetProperty("code", out _));
        }

        Assert.Equal("Ručak", Assert.Single((await ownerClient.GetFromJsonAsync<TripDetailsResponse>($"/api/trips/{trip.Id}"))!.Days[0].Items).Title);
    }

    [Fact]
    public async Task Itinerary_errors_carry_a_code()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var trip = await CreateAsync(client, NewTrip());
        var root = $"/api/trips/{trip.Id}";
        for (var index = 0; index < 15; index++)
            await OkTripAsync(client.PostAsJsonAsync($"{root}/days/1/items", new { title = $"{index}" }));

        await IsRefusedAsync(HttpStatusCode.NotFound, "day-not-found", client.PostAsJsonAsync($"{root}/days/4/items", new { title = "Ručak" }));
        await IsRefusedAsync(HttpStatusCode.NotFound, "item-not-found", client.DeleteAsync($"{root}/items/{Guid.NewGuid()}"));
        await IsRefusedAsync(HttpStatusCode.NotFound, "place-not-found", client.PostAsJsonAsync($"{root}/days/2/items", new { placeId = Guid.NewGuid() }));
        await IsRefusedAsync(HttpStatusCode.NotFound, "day-not-found", client.PutAsJsonAsync($"{root}/nights", new { nights = new[] { new { dayNumber = 4 } } }));
        await IsRefusedAsync(HttpStatusCode.NotFound, "accommodation-not-found",
            client.PutAsJsonAsync($"{root}/nights", new { nights = new[] { new { dayNumber = 1, accommodationId = Guid.NewGuid() } } }));
        await IsRefusedAsync(HttpStatusCode.Conflict, "item-limit", client.PostAsJsonAsync($"{root}/days/1/items", new { title = "16." }));
        await IsRefusedAsync(HttpStatusCode.Conflict, "stale-itinerary", client.PutAsJsonAsync($"{root}/days/1/order", new { itemIds = Array.Empty<Guid>() }));
    }

    [Fact]
    public async Task Day_route_returns_its_legs_and_forbids_storing_them()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync();
        var trip = await CreateAsync(client, NewTrip());
        var (bridge, bazaar) = (factory.KnownPlace(43.337), factory.KnownPlace(43.338));
        foreach (var placeId in new[] { bridge, bazaar })
            await OkTripAsync(client.PostAsJsonAsync($"/api/trips/{trip.Id}/days/2/items", new { placeId }));

        var response = await client.GetAsync($"/api/trips/{trip.Id}/days/2/route");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl!.NoStore);
        var body = await ReadJsonAsync(response);
        Assert.Equal(2, body.GetProperty("dayNumber").GetInt32());
        var leg = Assert.Single(body.GetProperty("legs").EnumerateArray());
        Assert.Equal((bridge, bazaar), (leg.GetProperty("fromId").GetGuid(), leg.GetProperty("toId").GetGuid()));
        Assert.Equal(JsonValueKind.Null, leg.GetProperty("requestedMode").ValueKind);
        Assert.Equal("walk", leg.GetProperty("travelMode").GetString());
        Assert.True(leg.GetProperty("available").GetBoolean());
        Assert.Equal(17.815, leg.GetProperty("geometry")[0][0].GetDouble());
    }

    [Fact]
    public async Task Day_route_is_refused_for_another_users_trip_and_an_unknown_day()
    {
        using var factory = new ApiFactory();
        using var owner = await factory.SignedInClientAsync("owner@example.com");
        using var other = await factory.SignedInClientAsync("other@example.com");
        var trip = await CreateAsync(owner, NewTrip());

        var foreign = await other.GetAsync($"/api/trips/{trip.Id}/days/1/route");

        Assert.Equal(HttpStatusCode.NotFound, foreign.StatusCode);
        Assert.False((await ReadJsonAsync(foreign)).TryGetProperty("code", out _));
        await IsRefusedAsync(HttpStatusCode.NotFound, "day-not-found", owner.GetAsync($"/api/trips/{trip.Id}/days/4/route"));
    }

    [Fact]
    public async Task Day_route_is_limited_per_user_and_not_per_address()
    {
        using var factory = new ApiFactory(routePermitLimit: 2);
        using var first = await factory.SignedInClientAsync("first@example.com");
        using var second = await factory.SignedInClientAsync("second@example.com");
        var firstTrip = await CreateAsync(first, NewTrip());
        var secondTrip = await CreateAsync(second, NewTrip());

        var statuses = new List<HttpStatusCode>();
        for (var index = 0; index < 3; index++)
            statuses.Add((await first.GetAsync($"/api/trips/{firstTrip.Id}/days/1/route")).StatusCode);

        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.OK, HttpStatusCode.TooManyRequests], statuses);
        Assert.Equal(HttpStatusCode.OK, (await second.GetAsync($"/api/trips/{secondTrip.Id}/days/1/route")).StatusCode);
        // Only the route is limited: the plan itself stays editable.
        Assert.Equal(HttpStatusCode.OK, (await first.GetAsync($"/api/trips/{firstTrip.Id}")).StatusCode);
    }

    /// <summary>One valid request per itinerary route.</summary>
    private static HttpRequestMessage[] ItineraryRequests(Guid trip, Guid item) =>
    [
        new(HttpMethod.Post, $"/api/trips/{trip}/days/1/items") { Content = JsonContent.Create(new { title = "Kafa" }) },
        new(HttpMethod.Put, $"/api/trips/{trip}/items/{item}") { Content = JsonContent.Create(new { title = "Kafa" }) },
        new(HttpMethod.Post, $"/api/trips/{trip}/items/{item}/move") { Content = JsonContent.Create(new { dayNumber = 2 }) },
        new(HttpMethod.Put, $"/api/trips/{trip}/days/1/order") { Content = JsonContent.Create(new { itemIds = new[] { item } }) },
        new(HttpMethod.Delete, $"/api/trips/{trip}/items/{item}"),
        new(HttpMethod.Get, $"/api/trips/{trip}/days/1/route"),
        new(HttpMethod.Put, $"/api/trips/{trip}/nights") { Content = JsonContent.Create(new { nights = new[] { new { dayNumber = 1 } } }) },
    ];

    private static async Task<TripDetailsResponse> OkTripAsync(Task<HttpResponseMessage> request)
    {
        var response = await request;
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<TripDetailsResponse>())!;
    }

    private static async Task IsRefusedAsync(HttpStatusCode status, string code, Task<HttpResponseMessage> request)
    {
        var response = await request;
        Assert.Equal(status, response.StatusCode);
        var body = await ReadJsonAsync(response);
        Assert.Equal(code, body.GetProperty("code").GetString());
        Assert.False(string.IsNullOrWhiteSpace(body.GetProperty("message").GetString()));
    }

    private static object NewTrip(string title = "Hercegovina", int dayCount = 3, Guid[]? destinationIds = null) =>
        new { title, startDate = (DateOnly?)null, dayCount, travelers = 2, destinationIds = destinationIds ?? [] };

    private static object Edit(string title = "Hercegovina", int dayCount = 3, bool removePlannedDays = false) =>
        new { title, startDate = (DateOnly?)null, dayCount, travelers = 2, destinationIds = Array.Empty<Guid>(), removePlannedDays };

    private static StringContent Json(string body) => new(body, Encoding.UTF8, "application/json");

    private static async Task<JsonElement> ReadJsonAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>());

    private static async Task<TripDetailsResponse> CreateAsync(HttpClient client, object trip)
    {
        var response = await client.PostAsJsonAsync("/api/trips", trip);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<TripDetailsResponse>())!;
    }

    private sealed class ApiFactory(int routePermitLimit = 30) : TestApiFactory
    {
        private readonly InMemoryUsers users = new();
        private readonly InMemoryTripRepository trips = new();

        /// <summary>Adds a destination the trip API can plan with and returns its id.</summary>
        public Guid KnownDestination()
        {
            var destination = new Destination
            {
                Id = Guid.NewGuid(), Slug = $"destination-{trips.Destinations.Count}", Name = "Destination",
                Type = "grad", Region = "Federacija BiH", Latitude = 43.34, Longitude = 17.81,
            };
            trips.Destinations[destination.Id] = destination;
            return destination.Id;
        }

        /// <summary>Adds a place the itinerary can hold and returns its id.</summary>
        public Guid KnownPlace(double latitude = 43.337)
        {
            var place = new Place { Id = Guid.NewGuid(), Name = "Stari most", Category = "historic", Location = new Point(17.815, latitude) { SRID = 4326 } };
            trips.Places[place.Id] = place;
            return place.Id;
        }

        /// <summary>Adds an accommodation that a night can have and returns its id.</summary>
        public Guid KnownAccommodation(double latitude = 43.8593, double longitude = 18.4297) =>
            trips.AddAccommodation("Hotel Europe", latitude, longitude);

        public async Task<HttpClient> SignedInClientAsync(string email = "trips@example.com")
        {
            var client = CreateClient();
            var response = await client.PostAsJsonAsync("/api/auth/register", new { email, password = "password123", displayName = "Trips" });
            var token = (await response.Content.ReadFromJsonAsync<AuthResponse>())!.AccessToken;
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return client;
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.ConfigureAppConfiguration(configuration => configuration.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["RateLimiting:TripRoutePermitLimit"] = routePermitLimit.ToString()
            }));
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IRoutingProvider>();
                services.AddSingleton<IRoutingProvider>(new FakeRoutingProvider());
                services.RemoveAll<IUserRepository>();
                services.RemoveAll<ITripRepository>();
                services.AddSingleton<IUserRepository>(users);
                services.AddSingleton<ITripRepository>(trips);
            });
        }
    }
}
