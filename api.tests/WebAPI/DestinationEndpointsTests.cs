using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.Interfaces;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.WebAPI;

public sealed class DestinationEndpointsTests
{
    [Fact]
    public async Task Details_is_public_and_returns_coordinates_places_and_localized_content()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        var response = await client.GetAsync("/api/destinations/mostar?language=en");
        var body = await response.Content.ReadFromJsonAsync<DestinationDetailsResponse>();
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.NotNull(body);
        Assert.Equal("mostar", body.Slug);
        Assert.Equal("English description", body.Description);
        Assert.Equal(43.3373, body.Latitude);
        Assert.Equal(17.815, body.Longitude);
        Assert.Equal(2, body.SuggestedStayMinDays);
        Assert.Equal("restaurant", Assert.Single(body.Places).Category);
        Assert.Equal(518, body.ElevationMeters);
        Assert.Equal("Test author", body.ImageAttribution!.Author);
        Assert.Equal("CC BY-SA", body.DescriptionAttribution!.License);
    }

    [Theory]
    [InlineData("/api/destinations/missing", HttpStatusCode.NotFound)]
    [InlineData("/api/destinations/mostar?language=de", HttpStatusCode.BadRequest)]
    public async Task Details_handles_unknown_slug_and_unsupported_language(string url, HttpStatusCode expected)
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        Assert.Equal(expected, (await client.GetAsync(url)).StatusCode);
    }

    [Fact]
    public async Task Details_defaults_to_bosnian_and_preserves_empty_places()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        var body = await client.GetFromJsonAsync<DestinationDetailsResponse>("/api/destinations/trebinje");
        Assert.NotNull(body);
        Assert.Equal("Opis", body.Description);
        Assert.Empty(body.Places);
    }

    [Fact]
    public async Task Details_returns_type_best_seasons_and_best_time_language()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        var body = await client.GetFromJsonAsync<DestinationDetailsResponse>("/api/destinations/mostar?language=en");
        Assert.NotNull(body);
        Assert.Equal("grad", body.Type);
        Assert.Equal(["spring", "summer"], body.BestSeasons);
        Assert.Equal("en", body.BestTimeToVisitLanguage);
    }

    [Fact]
    public async Task Nearby_is_public_and_keeps_repository_order()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        var response = await client.GetAsync("/api/destinations/mostar/nearby");
        var body = await response.Content.ReadFromJsonAsync<DestinationNearbyResponse[]>();
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.NotNull(body);
        Assert.Equal(["pocitelj", "blagaj"], body.Select(item => item.Slug));
        Assert.Equal(4, factory.Nearby.LastLimit);
    }

    [Fact]
    public async Task Nearby_passes_requested_limit()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/destinations/mostar/nearby?limit=8")).StatusCode);
        Assert.Equal(8, factory.Nearby.LastLimit);
    }

    [Theory]
    [InlineData("0")]
    [InlineData("9")]
    [InlineData("-1")]
    [InlineData("abc")]
    public async Task Nearby_rejects_invalid_limits(string limit)
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync($"/api/destinations/mostar/nearby?limit={limit}")).StatusCode);
        Assert.Equal(0, factory.Nearby.Calls);
    }

    [Fact]
    public async Task Nearby_returns_404_for_unknown_or_oversized_slug()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/destinations/missing/nearby")).StatusCode);
        Assert.Equal(1, factory.Nearby.Calls);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/destinations/{new string('a', 181)}/nearby")).StatusCode);
        Assert.Equal(1, factory.Nearby.Calls);
    }

    [Fact]
    public async Task Nearby_is_rate_limited()
    {
        using var factory = new ApiFactory(nearbyPermitLimit: 1);
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/destinations/mostar/nearby")).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await client.GetAsync("/api/destinations/mostar/nearby")).StatusCode);
    }

    [Fact]
    public async Task Map_places_is_public_and_returns_the_complete_collection()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        var places = await client.GetFromJsonAsync<DestinationMapPlaceResponse[]>("/api/destinations/sarajevo/map-places");

        Assert.NotNull(places);
        Assert.Equal(80, places.Length);
        Assert.Equal("Mjesto 00", places[0].Name);
        Assert.Equal(0.25, places[0].DistanceKm);
    }

    [Fact]
    public async Task Map_places_returns_empty_and_not_found_states()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        var empty = await client.GetFromJsonAsync<DestinationMapPlaceResponse[]>("/api/destinations/trebinje/map-places");
        var missing = await client.GetAsync("/api/destinations/missing/map-places");

        Assert.Empty(empty!);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    [Fact]
    public async Task Recommend_requires_a_token()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/api/destinations/recommend", new { budgetTier = "standard", travelDays = 3, season = "summer", language = "bs" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Unhandled_errors_return_problem_details_without_exception_details()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/destinations/broken");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.DoesNotContain("secret", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("InvalidOperationException", body, StringComparison.Ordinal);
        Assert.DoesNotContain(" at ", body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Import_endpoint_is_not_exposed()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        // Imports happen only through the search fallback; "/{slug}" matches the path for GET only.
        var response = await client.PostAsJsonAsync("/api/destinations/import", new { qid = "Q123" });

        Assert.Contains(response.StatusCode, new[] { HttpStatusCode.NotFound, HttpStatusCode.MethodNotAllowed });
    }

    [Fact]
    public async Task Search_is_public_and_returns_filters_and_results()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/search?q=Bjelasnica&type=planina&region=Federacija%20BiH&language=bs");
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("bjelasnica", body.RootElement.GetProperty("items")[0].GetProperty("slug").GetString());
        Assert.Equal("planina", body.RootElement.GetProperty("filters").GetProperty("types")[0].GetString());
        Assert.True(body.RootElement.GetProperty("usedFallback").GetBoolean());
        var item = body.RootElement.GetProperty("items")[0];
        Assert.Equal(43.7151, item.GetProperty("latitude").GetDouble());
        Assert.Equal(18.2599, item.GetProperty("longitude").GetDouble());
    }

    [Theory]
    [InlineData("/api/search?language=de")]
    [InlineData("/api/search?q=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")]
    public async Task Search_validates_language_and_query_length(string url)
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync(url)).StatusCode);
    }

    [Fact]
    public async Task Search_is_rate_limited_per_client_ip()
    {
        using var factory = new ApiFactory(searchPermitLimit: 1);
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/search?q=Mostar")).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await client.GetAsync("/api/search?q=Jajce")).StatusCode);
    }

    [Fact]
    public async Task Weather_is_public_and_returns_forecast_and_climate()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        using var response = await client.GetAsync("/api/weather?lat=43.8563&lng=18.4131&date=2026-10-09");
        var weather = await response.Content.ReadFromJsonAsync<WeatherResponse>();
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.NotNull(weather);
        Assert.Single(weather.Forecast!.Data);
        Assert.Equal(13.4, weather.Climate!.Data.AverageTemperatureC);
        Assert.Equal(1, factory.Weather.Calls);
    }

    [Fact]
    public async Task Weather_returns_climate_when_forecast_is_outside_the_available_horizon()
    {
        using var factory = new ApiFactory();
        factory.Weather.Result = factory.Weather.Result! with
        {
            RequestedDate = new(2027, 7, 1),
            Forecast = null,
            Climate = new(new(7, 21.2, "1991–2020"), new(2026, 10, 9, 10, 0, 0, TimeSpan.Zero), false)
        };
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/weather?lat=43.8563&lng=18.4131&date=2027-07-01");
        var weather = await response.Content.ReadFromJsonAsync<WeatherResponse>();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Null(weather!.Forecast);
        Assert.Equal(21.2, weather.Climate!.Data.AverageTemperatureC);
    }

    [Theory]
    [InlineData("/api/weather?lng=18&date=2026-10-09")]
    [InlineData("/api/weather?lat=91&lng=18&date=2026-10-09")]
    [InlineData("/api/weather?lat=43&lng=181&date=2026-10-09")]
    [InlineData("/api/weather?lat=43&lng=18&date=09-10-2026")]
    [InlineData("/api/weather?lat=48.8566&lng=2.3522&date=2026-10-09")]
    [InlineData("/api/weather?lat=46&lng=18&date=2026-10-09")]
    [InlineData("/api/weather?lat=44&lng=20.5&date=2026-10-09")]
    public async Task Weather_validates_coordinates_and_iso_date(string url)
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync(url)).StatusCode);
        Assert.Equal(0, factory.Weather.Calls);
    }

    [Fact]
    public async Task Weather_returns_unavailable_and_is_rate_limited()
    {
        using var unavailableFactory = new ApiFactory();
        unavailableFactory.Weather.Result = null;
        using var unavailableClient = unavailableFactory.CreateClient();
        Assert.Equal(HttpStatusCode.ServiceUnavailable,
            (await unavailableClient.GetAsync("/api/weather?lat=43&lng=18&date=2026-10-09")).StatusCode);

        using var limitedFactory = new ApiFactory(weatherPermitLimit: 1);
        using var limitedClient = limitedFactory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await limitedClient.GetAsync("/api/weather?lat=43&lng=18&date=2026-10-09")).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await limitedClient.GetAsync("/api/weather?lat=44&lng=17&date=2026-10-09")).StatusCode);
    }

    [Fact]
    public async Task Recommend_validates_request_and_returns_at_most_five_localized_results()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", await RegisterAsync(client));

        var invalid = await client.PostAsJsonAsync("/api/destinations/recommend", new { budgetTier = "standard", travelDays = 15, season = "summer", language = "bs" });
        var missingLanguage = await client.PostAsJsonAsync("/api/destinations/recommend", new { budgetTier = "standard", travelDays = 3, season = "summer", language = (string?)null });
        var response = await client.PostAsJsonAsync("/api/destinations/recommend", new { budgetTier = "standard", travelDays = 3, season = "summer", language = "en" });
        using var results = JsonDocument.Parse(await response.Content.ReadAsStringAsync());

        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, missingLanguage.StatusCode);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(5, results.RootElement.GetArrayLength());
        Assert.False(string.IsNullOrWhiteSpace(results.RootElement[0].GetProperty("slug").GetString()));
        Assert.Equal("English description", results.RootElement[0].GetProperty("description").GetString());
        var reasons = results.RootElement[0].GetProperty("reasons");
        Assert.Empty(reasons.GetProperty("matchingTags").EnumerateArray());
        Assert.True(reasons.GetProperty("matchesSeason").GetBoolean());
        Assert.True(reasons.GetProperty("matchesBudget").GetBoolean());
        Assert.True(reasons.GetProperty("matchesDuration").GetBoolean());
        // The names the page reads.
        var stay = results.RootElement[0].GetProperty("stay");
        Assert.Equal(2, stay.GetProperty("minDays").GetInt32());
        Assert.Equal(4, stay.GetProperty("maxDays").GetInt32());
        Assert.Equal("summer", Assert.Single(results.RootElement[0].GetProperty("bestSeasons").EnumerateArray()).GetString());
        Assert.Equal(JsonValueKind.Null, results.RootElement[0].GetProperty("imageAlt").ValueKind);
    }

    [Fact]
    public async Task Recommend_scores_the_interests_in_the_body_and_rejects_ones_it_cannot_read()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", await RegisterAsync(client));

        var response = await client.PostAsJsonAsync("/api/destinations/recommend",
            new { budgetTier = "standard", travelDays = 3, season = "summer", language = "bs", interests = new[] { "historija" } });
        var invalid = await client.PostAsJsonAsync("/api/destinations/recommend",
            new { budgetTier = "standard", travelDays = 3, season = "summer", language = "bs", interests = new[] { "" } });
        using var results = JsonDocument.Parse(await response.Content.ReadAsStringAsync());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("historija", Assert.Single(results.RootElement[0].GetProperty("reasons").GetProperty("matchingTags").EnumerateArray()).GetString());
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
    }

    private static async Task<string> RegisterAsync(HttpClient client)
    {
        var response = await client.PostAsJsonAsync("/api/auth/register", new { email = "test@example.com", password = "password123", displayName = "Test" });
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return body.RootElement.GetProperty("accessToken").GetString()!;
    }

    [Theory]
    [InlineData("/api/destinations/mostar")]
    [InlineData("/api/destinations/sarajevo/map-places")]
    [InlineData("/api/destinations/trebinje")]
    [InlineData("/api/destinations/trebinje/map-places")]
    public async Task Reads_finish_without_calling_a_blocked_importer(string url)
    {
        using var factory = new ApiFactory();
        factory.Places.Block = true;
        using var client = factory.CreateClient();
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(3));
        using var response = await client.GetAsync(url, deadline.Token);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Empty(factory.Places.Calls);
    }

    [Theory]
    [InlineData(PlacesImportStatus.Refreshed, "refreshed")]
    [InlineData(PlacesImportStatus.Cached, "cached")]
    [InlineData(PlacesImportStatus.Deferred, "deferred")]
    public async Task Refresh_is_public_without_body_and_preserves_status_and_retry(PlacesImportStatus status, string expected)
    {
        using var factory = new ApiFactory();
        var retry = status == PlacesImportStatus.Deferred ? DateTimeOffset.UtcNow.AddMinutes(15) : (DateTimeOffset?)null;
        factory.Places.Result = new(status, retry);
        using var client = factory.CreateClient();
        using var response = await client.PostAsync("/api/destinations/sarajevo/places/refresh", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(new PlacesRefreshResponse(expected, retry), await response.Content.ReadFromJsonAsync<PlacesRefreshResponse>());
        Assert.Equal(new[] { "sarajevo" }, factory.Places.Calls);
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(2, body.RootElement.EnumerateObject().Count());
        Assert.True(body.RootElement.TryGetProperty("retryAt", out _));
    }

    [Fact]
    public async Task Refresh_unknown_slug_returns_not_found()
    {
        using var factory = new ApiFactory();
        factory.Places.Result = new(PlacesImportStatus.NotFound);
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsync("/api/destinations/missing/places/refresh", null)).StatusCode);
    }

    [Fact]
    public async Task Refresh_is_limited_to_twenty_requests_without_limiting_reads()
    {
        using var factory = new ApiFactory();
        factory.Places.Result = new(PlacesImportStatus.Cached);
        using var client = factory.CreateClient();
        for (var i = 0; i < 20; i++)
            Assert.Equal(HttpStatusCode.OK, (await client.PostAsync("/api/destinations/sarajevo/places/refresh", null)).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await client.PostAsync("/api/destinations/sarajevo/places/refresh", null)).StatusCode);
        Assert.Equal(20, factory.Places.Calls.Count);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/destinations/sarajevo/map-places")).StatusCode);
    }

    [Fact]
    public void Refresh_timeout_must_cover_sequential_attempts_and_cleanup()
    {
        var error = Assert.Throws<InvalidOperationException>(() =>
            TravelPlanner.Infrastructure.DependencyInjection.ValidatePlacesOptions(
                new PlacesImportOptions { RefreshTimeoutSeconds = 30 }, new()));
        Assert.Equal("Places/Overpass configuration is invalid.", error.Message);
    }

    [Fact]
    public async Task Concurrent_refresh_posts_import_once_and_then_use_the_cache()
    {
        using var factory = new ApiFactory(useRealImporter: true);
        factory.Provider.Hold = true;
        using var client = factory.CreateClient();
        var first = client.PostAsync("/api/destinations/sarajevo/places/refresh", null);
        try
        {
            await factory.Provider.Entered.Task.WaitAsync(TimeSpan.FromSeconds(3));
            using var second = await client.PostAsync("/api/destinations/sarajevo/places/refresh", null)
                .WaitAsync(TimeSpan.FromSeconds(3));
            var deferred = await second.Content.ReadFromJsonAsync<PlacesRefreshResponse>();
            Assert.Equal(HttpStatusCode.OK, second.StatusCode);
            Assert.Equal("deferred", deferred!.Status);
            Assert.NotNull(deferred.RetryAt);
            Assert.Equal(1, factory.Provider.Calls);
        }
        finally { factory.Provider.Release.TrySetResult(); }
        using var completed = await first;
        Assert.Equal(new PlacesRefreshResponse("refreshed", null), await completed.Content.ReadFromJsonAsync<PlacesRefreshResponse>());
        using var cached = await client.PostAsync("/api/destinations/sarajevo/places/refresh", null);
        Assert.Equal(new PlacesRefreshResponse("cached", null), await cached.Content.ReadFromJsonAsync<PlacesRefreshResponse>());
        Assert.Equal(1, factory.Provider.Calls);
    }

    [Fact]
    public async Task Refresh_uses_its_own_timeout_and_sets_cooldown()
    {
        using var factory = new ApiFactory(useRealImporter: true, refreshTimeoutSeconds: 1);
        factory.Provider.Hold = true;
        using var client = factory.CreateClient();

        using var response = await client.PostAsync("/api/destinations/sarajevo/places/refresh", null)
            .WaitAsync(TimeSpan.FromSeconds(4));
        var result = await response.Content.ReadFromJsonAsync<PlacesRefreshResponse>();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("deferred", result!.Status);
        Assert.NotNull(result.RetryAt);
        Assert.True(result.RetryAt > DateTimeOffset.UtcNow.AddMinutes(14));
        Assert.True(factory.Provider.CancellationObserved.Task.IsCompleted);
        Assert.False(factory.ImportRepository.HasActiveLease);
        Assert.Equal(result.RetryAt, factory.ImportRepository.NextAttemptAt);
    }

    [Fact]
    public async Task Client_abort_does_not_cancel_started_refresh()
    {
        using var factory = new ApiFactory(useRealImporter: true);
        factory.Provider.Hold = true;
        using var client = factory.CreateClient();
        using var requestCancellation = new CancellationTokenSource();
        var request = client.PostAsync("/api/destinations/sarajevo/places/refresh", null, requestCancellation.Token);
        await factory.Provider.Entered.Task.WaitAsync(TimeSpan.FromSeconds(3));

        requestCancellation.Cancel();
        await Task.Delay(100);
        factory.Provider.Release.TrySetResult();
        try { using var _ = await request; }
        catch (OperationCanceledException) { }
        await factory.ImportRepository.Cached.Task.WaitAsync(TimeSpan.FromSeconds(3));

        Assert.False(factory.Provider.CancellationObserved.Task.IsCompleted);
        using var cached = await client.PostAsync("/api/destinations/sarajevo/places/refresh", null);
        Assert.Equal(new PlacesRefreshResponse("cached", null), await cached.Content.ReadFromJsonAsync<PlacesRefreshResponse>());
        Assert.Equal(1, factory.Provider.Calls);
    }

    [Theory]
    [InlineData("missing", HttpStatusCode.NotFound)]
    [InlineData("unlocated", HttpStatusCode.OK)]
    public async Task Refresh_unknown_or_unlocated_destination_never_calls_provider(string slug, HttpStatusCode expected)
    {
        using var factory = new ApiFactory(useRealImporter: true);
        using var client = factory.CreateClient();
        using var response = await client.PostAsync($"/api/destinations/{slug}/places/refresh", null);
        Assert.Equal(expected, response.StatusCode);
        if (response.IsSuccessStatusCode)
            Assert.Equal(new PlacesRefreshResponse("deferred", null), await response.Content.ReadFromJsonAsync<PlacesRefreshResponse>());
        Assert.Equal(0, factory.Provider.Calls);
        Assert.Equal(0, factory.ImportRepository.Acquisitions);
    }

    private sealed class ApiFactory(int searchPermitLimit = 20,
        bool useRealImporter = false, int? refreshTimeoutSeconds = null, int weatherPermitLimit = 10,
        int nearbyPermitLimit = 30) : TestApiFactory
    {
        public NearbyDestinations Nearby { get; } = new();
        public PlacesImporter Places { get; } = new();
        public ImportRepository ImportRepository { get; } = new();
        public GatedProvider Provider { get; } = new();
        public Weather Weather { get; } = new();
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.ConfigureAppConfiguration(configuration => configuration.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["RateLimiting:DestinationSearchPermitLimit"] = searchPermitLimit.ToString(),
                ["RateLimiting:DestinationSearchWindowSeconds"] = "60",
                ["RateLimiting:WeatherPermitLimit"] = weatherPermitLimit.ToString(),
                ["RateLimiting:WeatherWindowSeconds"] = "60",
                ["RateLimiting:DestinationNearbyPermitLimit"] = nearbyPermitLimit.ToString(),
                ["RateLimiting:DestinationNearbyWindowSeconds"] = "60"
            }));
            builder.ConfigureTestServices(services =>
            {
                if (refreshTimeoutSeconds is not null)
                {
                    services.RemoveAll<PlacesImportOptions>();
                    services.AddSingleton(new PlacesImportOptions { RefreshTimeoutSeconds = refreshTimeoutSeconds.Value });
                }
                services.RemoveAll<IPlacesImportService>();
                if (useRealImporter)
                {
                    services.AddScoped<IPlacesImportService, PlacesImportService>();
                    services.RemoveAll<IPlacesImportRepository>();
                    services.RemoveAll<IPlacesProvider>();
                    services.AddSingleton<IPlacesImportRepository>(ImportRepository);
                    services.AddSingleton<IPlacesProvider>(Provider);
                }
                else services.AddSingleton<IPlacesImportService>(Places);
                services.RemoveAll<IUserRepository>();
                services.RemoveAll<IDestinationRepository>();
                services.AddSingleton<Users>();
                services.AddScoped<IUserRepository>(provider => provider.GetRequiredService<Users>());
                services.AddSingleton<IDestinationRepository>(new Destinations());
                services.RemoveAll<IDestinationDetailsRepository>();
                services.AddSingleton<IDestinationDetailsRepository>(new Details());
                services.RemoveAll<IDestinationMapRepository>();
                services.AddSingleton<IDestinationMapRepository>(new MapPlaces());
                services.RemoveAll<IDestinationNearbyRepository>();
                services.AddSingleton<IDestinationNearbyRepository>(Nearby);
                services.RemoveAll<IDestinationSearchService>();
                services.AddSingleton<IDestinationSearchService>(new Search());
                services.RemoveAll<IWeatherService>();
                services.AddSingleton<IWeatherService>(Weather);
            });
        }
    }

    private sealed class GatedProvider : IPlacesProvider
    {
        private int calls;
        public int Calls => calls;
        public bool Hold { get; set; }
        public TaskCompletionSource Entered { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public TaskCompletionSource Release { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public TaskCompletionSource CancellationObserved { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public async Task<PlacesData> GetPlacesAsync(PlacesQuery query, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref calls);
            Entered.TrySetResult();
            try
            {
                if (Hold) await Release.Task.WaitAsync(cancellationToken);
            }
            catch (OperationCanceledException)
            {
                CancellationObserved.TrySetResult();
                throw;
            }
            return new([]); // A successful empty response must still be cached.
        }
    }

    // Atomic test double; actual SQL concurrency is covered by PlacesIntegrationTests.
    private sealed class ImportRepository : IPlacesImportRepository
    {
        private readonly object sync = new();
        private readonly Guid id = Guid.NewGuid();
        private PlacesImportLease? active;
        private bool cached;
        public int Acquisitions { get; private set; }
        public bool HasActiveLease { get { lock (sync) return active is not null; } }
        public DateTimeOffset? NextAttemptAt { get; private set; }
        public TaskCompletionSource Cached { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public Task<PlacesImportTarget?> GetTargetAsync(string slug, CancellationToken cancellationToken) =>
            Task.FromResult<PlacesImportTarget?>(slug == "missing" ? null : new(id, slug == "unlocated" ? null : 43, 18));
        public Task<PlacesLeaseResult> TryAcquireAsync(Guid destinationId, PlacesImportLease candidate, DateTimeOffset now, TimeSpan ttl, CancellationToken cancellationToken)
        {
            lock (sync)
            {
                Acquisitions++;
                if (active is not null) return Task.FromResult(new PlacesLeaseResult(PlacesLeaseStatus.Deferred, RetryAt: now.AddMinutes(2)));
                if (cached) return Task.FromResult(new PlacesLeaseResult(PlacesLeaseStatus.Cached));
                active = candidate;
                return Task.FromResult(new PlacesLeaseResult(PlacesLeaseStatus.Acquired, active));
            }
        }
        public Task<bool> CompleteAsync(Guid destinationId, PlacesImportLease lease, PlacesData data, DateTimeOffset now, CancellationToken cancellationToken)
        {
            lock (sync)
            {
                if (active != lease) return Task.FromResult(false);
                active = null;
                cached = true;
                Cached.TrySetResult();
                return Task.FromResult(true);
            }
        }
        public Task FailAsync(Guid destinationId, PlacesImportLease lease, DateTimeOffset nextAttemptAt, CancellationToken cancellationToken)
        {
            lock (sync)
            {
                if (active == lease)
                {
                    active = null;
                    NextAttemptAt = nextAttemptAt;
                }
            }
            return Task.CompletedTask;
        }
    }

    private sealed class PlacesImporter : IPlacesImportService
    {
        public List<string> Calls { get; } = [];
        public bool Block { get; set; }
        public PlacesImportResult Result { get; set; } = new(PlacesImportStatus.Refreshed);
        public async Task<PlacesImportResult> RefreshAsync(string slug, CancellationToken cancellationToken)
        {
            Calls.Add(slug);
            if (Block) await Task.Delay(Timeout.InfiniteTimeSpan, cancellationToken);
            return Result;
        }
    }

    private sealed class Weather : IWeatherService
    {
        public int Calls { get; private set; }
        public WeatherResponse? Result { get; set; } = new(43.8563, 18.4131, new(2026, 10, 9), "Europe/Sarajevo",
            new([new(new(2026, 10, 9), 1, 7, 18, 10, 0, 12)], new(2026, 10, 9, 10, 0, 0, TimeSpan.Zero), false),
            new(new(10, 13.4, "1991–2020"), new(2026, 10, 9, 10, 0, 0, TimeSpan.Zero), false),
            new("Open-Meteo", "https://open-meteo.com/", "CC BY 4.0"));
        public Task<WeatherResponse?> GetWeatherAsync(double latitude, double longitude, DateOnly date, CancellationToken cancellationToken)
        {
            Calls++;
            return Task.FromResult(Result);
        }
    }

    private sealed class Details : IDestinationDetailsRepository
    {
        public Task<DestinationDetailsResponse?> GetBySlugAsync(string slug, string language, CancellationToken cancellationToken)
        {
            if (slug == "broken")
                throw new InvalidOperationException("Internal detail: Host=db.internal;Password=secret");
            DestinationDetailsResponse? result = slug is "mostar" or "trebinje"
                ? new(Guid.NewGuid(), slug, slug == "mostar" ? "Mostar" : "Trebinje", slug == "mostar" ? "Federacija BiH" : "Republika Srpska",
                    language == "en" ? "English description" : "Opis", "maj-septembar", 2, 3,
                    ["historija"], 43.3373, 17.815,
                    slug == "mostar" ? [new(Guid.NewGuid(), "Test restoran", "restaurant", 43.338, 17.816)] : [],
                    ElevationMeters: 518, ImageUrl: "https://images.test/test.jpg",
                    ImageAttribution: new("Test author", "CC BY-SA 4.0", "https://commons.test/Test"),
                    DescriptionAttribution: new("CC BY-SA", "https://wikipedia.test/Test"),
                    Type: slug == "mostar" ? "grad" : "other",
                    BestSeasons: slug == "mostar" ? ["spring", "summer"] : null,
                    BestTimeToVisitLanguage: slug == "mostar" ? "en" : null)
                : null;
            return Task.FromResult(result);
        }
    }

    private sealed class NearbyDestinations : IDestinationNearbyRepository
    {
        private int calls;
        public int Calls => calls;
        public int? LastLimit { get; private set; }
        public Task<IReadOnlyList<DestinationNearbyResponse>?> GetNearbyAsync(string slug, int limit, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref calls);
            LastLimit = limit;
            IReadOnlyList<DestinationNearbyResponse>? result = slug == "mostar"
                ? [new(Guid.NewGuid(), "pocitelj", "Počitelj", "grad", "Federacija BiH", 43.1342, 17.7322, 24.8, null, null),
                   new(Guid.NewGuid(), "blagaj", "Blagaj", "selo", "Federacija BiH", 43.2569, 17.8883, 30.1,
                       "https://images.test/blagaj.jpg", new("Author", "CC BY-SA 4.0", "https://commons.test/Blagaj"))]
                : null;
            return Task.FromResult(result);
        }
    }

    private sealed class Search : IDestinationSearchService
    {
        public Task<DestinationSearchResponse> SearchAsync(string? query, string? type, string? region, string language, CancellationToken cancellationToken) =>
            Task.FromResult(new DestinationSearchResponse(
                [new(Guid.NewGuid(), "bjelasnica", "Bjelašnica", "planina", "Federacija BiH", "Opis", "manual", null, null, null,
                    Latitude: 43.7151, Longitude: 18.2599)],
                new(["planina"], ["Federacija BiH"]), true));
    }

    private sealed class MapPlaces : IDestinationMapRepository
    {
        public Task<IReadOnlyList<DestinationMapPlaceResponse>?> GetPlacesBySlugAsync(string slug, CancellationToken cancellationToken)
        {
            IReadOnlyList<DestinationMapPlaceResponse>? places = slug switch
            {
                "sarajevo" => Enumerable.Range(0, 80).Select(index => new DestinationMapPlaceResponse(
                    Guid.NewGuid(), $"Mjesto {index:00}", index % 2 == 0 ? "attraction" : "restaurant",
                    43.84 + index * 0.0001, 18.39 + index * 0.0001, DistanceKm: index + 0.25)).ToArray(),
                "trebinje" => [],
                _ => null
            };
            return Task.FromResult(places);
        }
    }

    private sealed class Users : IUserRepository
    {
        private readonly List<User> users = [];
        public Task<User?> GetByEmailAsync(string normalizedEmail, CancellationToken cancellationToken) => Task.FromResult(users.SingleOrDefault(user => user.Email == normalizedEmail));
        public Task<User?> GetByIdAsync(Guid id, CancellationToken cancellationToken) => Task.FromResult(users.SingleOrDefault(user => user.Id == id));
        public Task AddAsync(User user, CancellationToken cancellationToken) { users.Add(user); return Task.CompletedTask; }
        public Task SaveChangesAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }

    private sealed class Destinations : IDestinationRepository
    {
        private readonly IReadOnlyList<Destination> destinations = Enumerable.Range(1, 6).Select(index => new Destination
        {
            Id = Guid.NewGuid(), Slug = $"grad-{index}", Name = $"Grad {index}", Region = "BiH", Description = "Opis", BestTimeToVisit = "Ljeto",
            BudgetTier = "standard", SuggestedStayMinDays = 2, SuggestedStayMaxDays = 4, BestSeasons = ["summer"], Tags = ["historija"],
            Translations = [new() { LanguageCode = "en", Description = "English description", BestTimeToVisit = "Summer" }]
        }).ToList();

        public Task<IReadOnlyList<Destination>> GetAllWithTranslationsAsync(CancellationToken cancellationToken) => Task.FromResult(destinations);
        public Task<DestinationCentre?> FindCentreAsync(Guid id, CancellationToken cancellationToken) => throw new NotSupportedException();
    }
}
