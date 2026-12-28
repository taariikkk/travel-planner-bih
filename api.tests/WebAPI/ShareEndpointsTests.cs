using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using NetTopologySuite.Geometries;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Tests.Fakes;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using Xunit;

namespace TravelPlanner.Api.Tests.WebAPI;

public sealed class ShareEndpointsTests
{
    private const string UnknownToken = "abcdefghijklmnopqrstuv";

    [Fact]
    public async Task Managing_a_link_requires_authentication()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        var path = $"/api/trips/{Guid.NewGuid()}/share";

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PutAsync(path, null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.DeleteAsync(path)).StatusCode);
    }

    [Fact]
    public async Task The_owner_makes_reads_and_turns_off_the_link()
    {
        using var factory = new ApiFactory();
        using var owner = await factory.SignedInClientAsync("owner@example.com");
        using var guest = factory.CreateClient();
        var path = $"/api/trips/{await PlanAsync(factory, owner)}/share";
        Assert.Equal(HttpStatusCode.NoContent, (await owner.GetAsync(path)).StatusCode);

        var made = await owner.PutAsync(path, null);
        var token = await TokenOfAsync(made);

        // The token is the whole permission: not to be left in the cache of a shared computer.
        Assert.True(made.Headers.CacheControl?.NoStore);
        var read = await owner.GetAsync(path);
        Assert.True(read.Headers.CacheControl?.NoStore);
        Assert.Equal(token, await TokenOfAsync(read));
        Assert.Equal(token, await TokenOfAsync(await owner.PutAsync(path, null)));
        Assert.Equal(HttpStatusCode.OK, (await guest.GetAsync($"/api/shared/{token}")).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await owner.DeleteAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await owner.DeleteAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await owner.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await guest.GetAsync($"/api/shared/{token}")).StatusCode);
        Assert.NotEqual(token, await TokenOfAsync(await owner.PutAsync(path, null)));
    }

    [Fact]
    public async Task Another_users_trip_answers_like_an_unknown_one()
    {
        using var factory = new ApiFactory();
        using var owner = await factory.SignedInClientAsync("owner@example.com");
        using var stranger = await factory.SignedInClientAsync("stranger@example.com");
        var trip = await PlanAsync(factory, owner);
        var token = await TokenOfAsync(await owner.PutAsync($"/api/trips/{trip}/share", null));

        foreach (var path in new[] { $"/api/trips/{trip}/share", $"/api/trips/{Guid.NewGuid()}/share" })
        {
            Assert.Equal(HttpStatusCode.NotFound, (await stranger.GetAsync(path)).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await stranger.PutAsync(path, null)).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await stranger.DeleteAsync(path)).StatusCode);
        }
        Assert.Equal(HttpStatusCode.OK, (await stranger.GetAsync($"/api/shared/{token}")).StatusCode);
    }

    [Fact]
    public async Task The_shared_trip_carries_only_what_the_dialog_promises()
    {
        using var factory = new ApiFactory();
        using var owner = await factory.SignedInClientAsync("owner@example.com");
        using var guest = factory.CreateClient();
        var trip = await PlanAsync(factory, owner);
        var token = await TokenOfAsync(await owner.PutAsync($"/api/trips/{trip}/share", null));

        var response = await guest.GetAsync($"/api/shared/{token}");

        Assert.True(response.Headers.CacheControl?.NoStore);
        var text = await response.Content.ReadAsStringAsync();
        // A field added later has to be added here too, which is the moment to ask whether a stranger may see it.
        Assert.Equal(
            [
                "title", "startDate", "endDate", "dayCount", "travelers",
                "destinations", "destinations.slug", "destinations.name", "destinations.latitude", "destinations.longitude",
                "destinations.imageUrl", "destinations.imageAttribution", "destinations.imageAttribution.author",
                "destinations.imageAttribution.license", "destinations.imageAttribution.url", "destinations.imageAttribution.licenseUrl",
                "days", "days.dayNumber", "days.date",
                "days.accommodation", "days.accommodation.name", "days.accommodation.type", "days.accommodation.latitude", "days.accommodation.longitude",
                "days.items", "days.items.title", "days.items.startTime", "days.items.durationMinutes",
                "days.items.place", "days.items.place.name", "days.items.place.category", "days.items.place.latitude", "days.items.place.longitude",
            ],
            FieldsOf(JsonDocument.Parse(text).RootElement, "").Distinct());
        foreach (var hidden in new[] { "Kod 4711", "Vlasnik", "owner@example.com", "777", trip.ToString() }.Concat(factory.Ids.Select(id => id.ToString())))
            Assert.DoesNotContain(hidden, text, StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData(UnknownToken)]
    [InlineData("short")]
    [InlineData("abcdefghijklmnopqrstu%27")]
    [InlineData("abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz")]
    public async Task A_malformed_an_unknown_and_a_turned_off_link_answer_the_same(string token)
    {
        using var factory = new ApiFactory();
        using var owner = await factory.SignedInClientAsync("owner@example.com");
        using var guest = factory.CreateClient();
        var path = $"/api/trips/{await PlanAsync(factory, owner)}/share";
        var off = await TokenOfAsync(await owner.PutAsync(path, null));
        await owner.DeleteAsync(path);

        var response = await guest.GetAsync($"/api/shared/{token}");
        var turnedOff = await guest.GetAsync($"/api/shared/{off}");

        Assert.Equal((HttpStatusCode.NotFound, HttpStatusCode.NotFound), (response.StatusCode, turnedOff.StatusCode));
        Assert.Equal(await turnedOff.Content.ReadAsStringAsync(), await response.Content.ReadAsStringAsync());
        Assert.True(response.Headers.CacheControl?.NoStore);
    }

    [Fact]
    public async Task The_link_of_a_deleted_trip_opens_nothing()
    {
        using var factory = new ApiFactory();
        using var owner = await factory.SignedInClientAsync("owner@example.com");
        using var guest = factory.CreateClient();
        var trip = await PlanAsync(factory, owner);
        var token = await TokenOfAsync(await owner.PutAsync($"/api/trips/{trip}/share", null));

        Assert.Equal(HttpStatusCode.NoContent, (await owner.DeleteAsync($"/api/trips/{trip}")).StatusCode);

        Assert.Equal(HttpStatusCode.NotFound, (await guest.GetAsync($"/api/shared/{token}")).StatusCode);
    }

    [Fact]
    public async Task Opening_links_is_rate_limited()
    {
        using var factory = new ApiFactory(permitLimit: 1);
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/shared/{UnknownToken}")).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await client.GetAsync($"/api/shared/{UnknownToken}")).StatusCode);
    }

    [Fact]
    public async Task The_token_is_never_logged_even_when_the_request_fails()
    {
        using var factory = new ApiFactory(permitLimit: 3);
        using var owner = await factory.SignedInClientAsync("owner@example.com");
        using var guest = factory.CreateClient();
        var path = $"/api/trips/{await PlanAsync(factory, owner)}/share";
        var token = await TokenOfAsync(await owner.PutAsync(path, null));

        Assert.Equal(HttpStatusCode.OK, (await guest.GetAsync($"/api/shared/{token}")).StatusCode);
        factory.Links.FailLookups = true;
        Assert.Equal(HttpStatusCode.InternalServerError, (await guest.GetAsync($"/api/shared/{token}")).StatusCode);
        factory.Links.FailLookups = false;
        await owner.DeleteAsync(path);
        Assert.Equal(HttpStatusCode.NotFound, (await guest.GetAsync($"/api/shared/{token}")).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await guest.GetAsync($"/api/shared/{token}")).StatusCode);

        // The failure is there, so the log was really being listened to.
        Assert.Contains(factory.Log, line => line.Contains("unhandled exception", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(factory.Log, line => line.Contains(token, StringComparison.Ordinal));
    }

    private static async Task<string> TokenOfAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(["token", "createdAt"], body.EnumerateObject().Select(property => property.Name));
        return body.GetProperty("token").GetString()!;
    }

    private static IEnumerable<string> FieldsOf(JsonElement element, string path) => element.ValueKind switch
    {
        JsonValueKind.Object => element.EnumerateObject().SelectMany(property => FieldsOf(property.Value, $"{path}{property.Name}.").Prepend(path + property.Name)),
        JsonValueKind.Array => element.EnumerateArray().SelectMany(item => FieldsOf(item, path)),
        _ => [],
    };

    /// <summary>A trip with everything that can be on one: a photo, a stop with a note, a free stop, a night, a budget and an expense.</summary>
    private static async Task<Guid> PlanAsync(ApiFactory factory, HttpClient client)
    {
        var (destination, place, stay) = factory.AddMostar();
        var created = await client.PostAsJsonAsync("/api/trips", new
        {
            title = "Zima u Mostaru", startDate = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(20), dayCount = 2, travelers = 2, destinationIds = new[] { destination },
        });
        var trip = (await created.Content.ReadFromJsonAsync<TripDetailsResponse>())!.Id;
        HttpResponseMessage[] changes =
        [
            await client.PostAsJsonAsync($"/api/trips/{trip}/days/1/items", new { placeId = place, startTime = "10:30", durationMinutes = 45, notes = "Kod 4711" }),
            await client.PostAsJsonAsync($"/api/trips/{trip}/days/1/items", new { title = "Ručak" }),
            await client.PutAsJsonAsync($"/api/trips/{trip}/nights", new { nights = new[] { new { dayNumber = 1, accommodationId = stay } } }),
            await client.PutAsJsonAsync($"/api/trips/{trip}/budget", new { plannedKm = 777 }),
            await client.PostAsJsonAsync($"/api/trips/{trip}/expenses", new { category = "food", amountKm = 77.7, description = "Kod 4711" }),
        ];
        Assert.All(changes, change => Assert.True(change.IsSuccessStatusCode, change.StatusCode.ToString()));
        return trip;
    }

    private sealed class ApiFactory : TestApiFactory
    {
        private readonly int permitLimit;
        private readonly InMemoryUsers users = new();
        private readonly InMemoryTripRepository trips = new();

        public ApiFactory(int permitLimit = 60)
        {
            this.permitLimit = permitLimit;
            Links = new FailingLinks(new InMemoryShareLinkRepository(trips));
        }

        public FailingLinks Links { get; }

        public ConcurrentQueue<string> Log { get; } = [];

        /// <summary>What a stranger must not see: the ids of the destination, the place and the stay.</summary>
        public List<Guid> Ids { get; } = [];

        public (Guid Destination, Guid Place, Guid Stay) AddMostar()
        {
            var mostar = new Destination
            {
                Id = Guid.NewGuid(), Slug = "mostar", Name = "Mostar", Type = "city", Region = "Federacija BiH", IsDestination = true,
                Latitude = 43.3438, Longitude = 17.8078, ImageUrl = "https://images.example/mostar.jpg", ImageAuthor = "Kenneth Sonntag",
                ImageLicense = "Unsplash License", ImageSourceUrl = "https://photos.example/mostar", ImageLicenseUrl = "https://photos.example/license",
            };
            var bridge = new Place { Id = Guid.NewGuid(), Name = "Stari most", Category = "historic", Location = new Point(17.815, 43.3373) { SRID = 4326 } };
            trips.Destinations.Add(mostar.Id, mostar);
            trips.Places.Add(bridge.Id, bridge);
            var stay = trips.AddAccommodation("Motel Neretva");
            Ids.AddRange([mostar.Id, bridge.Id, stay]);
            return (mostar.Id, bridge.Id, stay);
        }

        public async Task<HttpClient> SignedInClientAsync(string email)
        {
            var client = CreateClient();
            var response = await client.PostAsJsonAsync("/api/auth/register", new { email, password = "password123", displayName = "Vlasnik" });
            var token = (await response.Content.ReadFromJsonAsync<AuthResponse>())!.AccessToken;
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return client;
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.ConfigureAppConfiguration(configuration => configuration.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["RateLimiting:SharedTripPermitLimit"] = permitLimit.ToString()
            }));
            // Beside the levels from appsettings.json, as every other log.
            builder.ConfigureLogging(logging => logging.AddProvider(new RecordingLogs(Log)));
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IUserRepository>();
                services.RemoveAll<ITripRepository>();
                services.RemoveAll<IExpenseRepository>();
                services.RemoveAll<IShareLinkRepository>();
                services.AddSingleton<IUserRepository>(users);
                services.AddSingleton<ITripRepository>(trips);
                services.AddSingleton<IExpenseRepository>(new InMemoryExpenseRepository(trips));
                services.AddSingleton<IShareLinkRepository>(Links);
            });
        }
    }

    private sealed class FailingLinks(InMemoryShareLinkRepository inner) : IShareLinkRepository
    {
        public bool FailLookups { get; set; }

        public Task<bool> OwnsTripAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) => inner.OwnsTripAsync(tripId, userId, cancellationToken);
        public Task<ShareLink?> FindAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) => inner.FindAsync(tripId, userId, cancellationToken);
        public Task<bool> AddAsync(ShareLink link, CancellationToken cancellationToken) => inner.AddAsync(link, cancellationToken);
        public Task DeleteAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) => inner.DeleteAsync(tripId, userId, cancellationToken);

        public Task<Trip?> FindSharedTripAsync(string token, CancellationToken cancellationToken) =>
            FailLookups ? throw new InvalidOperationException("The database is away.") : inner.FindSharedTripAsync(token, cancellationToken);
    }

    private sealed class RecordingLogs(ConcurrentQueue<string> lines) : ILoggerProvider, ILogger
    {
        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            lines.Enqueue($"{formatter(state, exception)} {exception}");
        public void Dispose()
        {
        }
    }
}
