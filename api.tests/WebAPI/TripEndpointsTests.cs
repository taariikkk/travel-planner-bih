using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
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
        factory.AddItem(trip.Id, dayNumber: 2);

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

    private sealed class ApiFactory : TestApiFactory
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

        /// <summary>Puts an itinerary item on a day; the itinerary API does not exist yet.</summary>
        public void AddItem(Guid tripId, int dayNumber)
        {
            var day = trips.Stored(tripId).Days.Single(day => day.DayNumber == dayNumber);
            day.ItineraryItems.Add(new ItineraryItem
            {
                Id = Guid.NewGuid(), Order = day.ItineraryItems.Count,
                Place = new Place { Id = Guid.NewGuid(), Name = "Stari most", Category = "historic", Location = new Point(17.815, 43.337) { SRID = 4326 } },
            });
        }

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
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IUserRepository>();
                services.RemoveAll<ITripRepository>();
                services.AddSingleton<IUserRepository>(users);
                services.AddSingleton<ITripRepository>(trips);
            });
        }
    }
}
