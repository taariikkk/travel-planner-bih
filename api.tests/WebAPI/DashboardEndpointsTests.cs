using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TravelPlanner.Api.Tests.Fakes;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using Xunit;

namespace TravelPlanner.Api.Tests.WebAPI;

public sealed class DashboardEndpointsTests
{
    // Upcoming in every time zone, whenever the test runs.
    private static readonly DateOnly Start = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(20);

    [Fact]
    public async Task The_dashboard_requires_authentication()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/dashboard")).StatusCode);
    }

    [Fact]
    public async Task The_dashboard_brings_the_trip_the_money_and_the_saved_places_and_is_never_stored()
    {
        using var factory = new ApiFactory();
        using var client = await factory.SignedInClientAsync("owner@example.com");
        var trip = await PlanAsync(factory, client);

        var response = await client.GetAsync("/api/dashboard");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.NoStore);
        // Read by name, as the web client does.
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        var today = DateOnly.Parse(body.GetProperty("today").GetString()!, CultureInfo.InvariantCulture);
        Assert.Equal(Start.DayNumber - today.DayNumber, body.GetProperty("daysUntilStart").GetInt32());
        Assert.Equal(JsonValueKind.Null, body.GetProperty("currentDay").ValueKind);
        Assert.Equal(trip, body.GetProperty("trip").GetProperty("id").GetGuid());
        Assert.Equal(3, body.GetProperty("trip").GetProperty("days").GetArrayLength());
        Assert.Equal((12.4m, 800m), (body.GetProperty("totals").GetProperty("spentKm").GetDecimal(), body.GetProperty("totals").GetProperty("plannedKm").GetDecimal()));
        var summary = Assert.Single(body.GetProperty("trips").EnumerateArray());
        Assert.Equal((trip, 12.4m), (summary.GetProperty("tripId").GetGuid(), summary.GetProperty("totalKm").GetDecimal()));
        var saved = Assert.Single(body.GetProperty("saved").EnumerateArray());
        Assert.Equal("mostar", saved.GetProperty("destination").GetProperty("slug").GetString());
    }

    [Fact]
    public async Task Another_users_trips_money_and_places_do_not_show()
    {
        using var factory = new ApiFactory();
        using var owner = await factory.SignedInClientAsync("owner@example.com");
        using var stranger = await factory.SignedInClientAsync("stranger@example.com");
        await PlanAsync(factory, owner);

        var dashboard = await stranger.GetFromJsonAsync<DashboardResponse>("/api/dashboard");

        Assert.Null(dashboard!.Trip);
        Assert.Equal(new DashboardTotalsResponse(0m, 0m), dashboard.Totals);
        Assert.Empty(dashboard.Trips);
        Assert.Empty(dashboard.Saved);
    }

    /// <summary>A trip of three days with a planned budget and an expense, and one saved destination.</summary>
    private static async Task<Guid> PlanAsync(ApiFactory factory, HttpClient client)
    {
        var created = await client.PostAsJsonAsync("/api/trips", new { title = "Hercegovina", startDate = Start, dayCount = 3, travelers = 2 });
        var trip = (await created.Content.ReadFromJsonAsync<TripDetailsResponse>())!.Id;
        var mostar = new TripDestinationResponse(Guid.NewGuid(), "mostar", "Mostar", "city", "Federacija BiH", 43.3438, 17.8078, null, null);
        factory.SavedPlaces.Targets.Add(mostar.Id, new SavedTarget(null, mostar));
        HttpResponseMessage[] changes =
        [
            await client.PutAsJsonAsync($"/api/trips/{trip}/budget", new { plannedKm = 800 }),
            await client.PostAsJsonAsync($"/api/trips/{trip}/expenses", new { category = "food", amountKm = 12.4 }),
            await client.PostAsJsonAsync("/api/saved-places", new { destinationId = mostar.Id }),
        ];
        Assert.All(changes, change => Assert.Equal(HttpStatusCode.OK, change.StatusCode));
        return trip;
    }

    private sealed class ApiFactory : TestApiFactory
    {
        private readonly InMemoryUsers users = new();
        private readonly InMemoryTripRepository trips = new();

        public InMemorySavedPlaceRepository SavedPlaces { get; } = new();

        public async Task<HttpClient> SignedInClientAsync(string email)
        {
            var client = CreateClient();
            var response = await client.PostAsJsonAsync("/api/auth/register", new { email, password = "password123", displayName = "Dashboard" });
            var token = (await response.Content.ReadFromJsonAsync<AuthResponse>())!.AccessToken;
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return client;
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IUserRepository>();
            services.RemoveAll<ITripRepository>();
            services.RemoveAll<IExpenseRepository>();
            services.RemoveAll<ISavedPlaceRepository>();
            services.AddSingleton<IUserRepository>(users);
            services.AddSingleton<ITripRepository>(trips);
            services.AddSingleton<IExpenseRepository>(new InMemoryExpenseRepository(trips));
            services.AddSingleton<ISavedPlaceRepository>(SavedPlaces);
        });
    }
}
