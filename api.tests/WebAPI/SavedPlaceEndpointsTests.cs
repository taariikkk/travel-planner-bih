using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TravelPlanner.Api.Tests.Fakes;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using Xunit;

namespace TravelPlanner.Api.Tests.WebAPI;

public sealed class SavedPlaceEndpointsTests
{
    [Fact]
    public async Task Saved_place_endpoints_require_authentication()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/saved-places")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/saved-places", new { destinationId = Guid.NewGuid() })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.DeleteAsync($"/api/saved-places/{Guid.NewGuid()}")).StatusCode);
    }

    [Fact]
    public async Task Add_validates_exactly_one_target_and_is_idempotent()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", await RegisterAsync(client));
        var destinationId = factory.KnownTarget();

        var neither = await client.PostAsJsonAsync("/api/saved-places", new { });
        var both = await client.PostAsJsonAsync("/api/saved-places", new { destinationId, placeId = Guid.NewGuid() });
        var first = await client.PostAsJsonAsync("/api/saved-places", new { destinationId });
        var second = await client.PostAsJsonAsync("/api/saved-places", new { destinationId });
        var firstBody = await first.Content.ReadFromJsonAsync<SavedPlaceResponse>();
        var secondBody = await second.Content.ReadFromJsonAsync<SavedPlaceResponse>();

        Assert.Equal(HttpStatusCode.BadRequest, neither.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, both.StatusCode);
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        Assert.NotNull(firstBody);
        Assert.Equal(firstBody.Id, secondBody!.Id);
        Assert.Equal(destinationId, firstBody.DestinationId);
    }

    [Fact]
    public async Task List_returns_only_current_users_saved_places()
    {
        using var factory = new ApiFactory();
        using var firstClient = factory.CreateClient();
        using var secondClient = factory.CreateClient();
        firstClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", await RegisterAsync(firstClient, "first@example.com"));
        secondClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", await RegisterAsync(secondClient, "second@example.com"));
        var firstDestination = factory.KnownTarget();
        var secondDestination = factory.KnownTarget();

        await firstClient.PostAsJsonAsync("/api/saved-places", new { destinationId = firstDestination });
        await secondClient.PostAsJsonAsync("/api/saved-places", new { destinationId = secondDestination });
        var savedPlaces = await firstClient.GetFromJsonAsync<SavedPlaceResponse[]>("/api/saved-places");

        var savedPlace = Assert.Single(savedPlaces!);
        Assert.Equal(firstDestination, savedPlace.DestinationId);
    }

    [Fact]
    public async Task List_describes_a_saved_place_with_its_destination_and_a_saved_destination()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", await RegisterAsync(client));
        var mostar = new TripDestinationResponse(Guid.NewGuid(), "mostar", "Mostar", "city", "Federacija BiH", 43.3438, 17.8078,
            "https://images.unsplash.com/mostar", new ImageAttributionResponse("Kenneth Sonntag", "Unsplash License", "https://unsplash.com/photos/mostar"));
        var bridge = new TripPlaceResponse(Guid.NewGuid(), "Stari most", "historic", 43.337, 17.815);
        factory.SavedPlaces.Targets.Add(bridge.Id, new SavedTarget(bridge, mostar));
        factory.SavedPlaces.Targets.Add(mostar.Id, new SavedTarget(null, mostar));
        await client.PostAsJsonAsync("/api/saved-places", new { placeId = bridge.Id });
        await client.PostAsJsonAsync("/api/saved-places", new { destinationId = mostar.Id });

        var savedPlaces = await client.GetFromJsonAsync<SavedPlaceResponse[]>("/api/saved-places");

        Assert.Equal([(mostar.Id, null, null, mostar), (null, bridge.Id, bridge, mostar)],
            savedPlaces!.Select(saved => (saved.DestinationId, saved.PlaceId, saved.Place, saved.Destination)));
    }

    [Fact]
    public async Task Add_returns_not_found_for_an_unknown_destination_or_place()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", await RegisterAsync(client));

        var destination = await client.PostAsJsonAsync("/api/saved-places", new { destinationId = Guid.NewGuid() });
        var place = await client.PostAsJsonAsync("/api/saved-places", new { placeId = Guid.NewGuid() });

        Assert.Equal(HttpStatusCode.NotFound, destination.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, place.StatusCode);
    }

    [Fact]
    public async Task Delete_of_another_users_saved_place_looks_like_an_unknown_id()
    {
        using var factory = new ApiFactory();
        using var ownerClient = factory.CreateClient();
        using var otherClient = factory.CreateClient();
        ownerClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", await RegisterAsync(ownerClient, "owner@example.com"));
        otherClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", await RegisterAsync(otherClient, "other@example.com"));
        var saved = await (await ownerClient.PostAsJsonAsync("/api/saved-places", new { destinationId = factory.KnownTarget() })).Content.ReadFromJsonAsync<SavedPlaceResponse>();

        // 404, not 403: the response must not reveal that the id exists.
        Assert.Equal(HttpStatusCode.NotFound, (await otherClient.DeleteAsync($"/api/saved-places/{saved!.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ownerClient.DeleteAsync($"/api/saved-places/{Guid.NewGuid()}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await ownerClient.DeleteAsync($"/api/saved-places/{saved.Id}")).StatusCode);
    }

    private static async Task<string> RegisterAsync(HttpClient client, string email = "saved@example.com")
    {
        var response = await client.PostAsJsonAsync("/api/auth/register", new { email, password = "password123", displayName = "Saved" });
        return (await response.Content.ReadFromJsonAsync<AuthResponse>())!.AccessToken;
    }

    private sealed class ApiFactory : TestApiFactory
    {
        private readonly InMemoryUsers users = new();

        public InMemorySavedPlaceRepository SavedPlaces { get; } = new();

        /// <summary>Returns the id of a destination or place that exists.</summary>
        public Guid KnownTarget()
        {
            var id = Guid.NewGuid();
            SavedPlaces.Targets.Add(id, new SavedTarget());
            return id;
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IUserRepository>();
                services.RemoveAll<ISavedPlaceRepository>();
                services.AddSingleton<IUserRepository>(users);
                services.AddSingleton<ISavedPlaceRepository>(SavedPlaces);
            });
        }
    }
}
