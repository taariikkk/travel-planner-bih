using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using Xunit;

namespace TravelPlanner.Api.Tests.WebAPI;

public sealed class AccommodationEndpointsTests
{
    private static readonly Guid Sarajevo = Guid.NewGuid();
    private static readonly Guid Mostar = Guid.NewGuid();

    [Fact]
    public async Task The_list_is_public_and_carries_the_price_with_the_day_it_was_checked()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        using var response = await client.GetAsync($"/api/accommodations?destinationId={Sarajevo}");
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var item = Assert.Single(body.RootElement.EnumerateArray());
        Assert.Equal("Hotel Story", item.GetProperty("name").GetString());
        Assert.Equal("hotel", item.GetProperty("type").GetString());
        var price = item.GetProperty("pricePerNight");
        Assert.Equal((53, 184), (price.GetProperty("minKm").GetDecimal(), price.GetProperty("maxKm").GetDecimal()));
        Assert.True(price.GetProperty("isApproximate").GetBoolean());
        Assert.Equal("2026-12-26", price.GetProperty("checkedOn").GetString());
    }

    [Fact]
    public async Task A_destination_without_accommodation_is_an_empty_list()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        Assert.Equal("[]", await client.GetStringAsync($"/api/accommodations?destinationId={Mostar}"));
    }

    [Fact]
    public async Task An_unknown_destination_is_not_found()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/accommodations?destinationId={Guid.NewGuid()}")).StatusCode);
    }

    [Theory]
    [InlineData("")]
    [InlineData("?destinationId=")]
    [InlineData("?destinationId=sarajevo")]
    [InlineData("?destinationId=00000000-0000-0000-0000-00000000000")]
    [InlineData("?destinationId=1&destinationId=2")]
    public async Task A_missing_or_malformed_id_is_refused_before_the_service(string query)
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        using var response = await client.GetAsync($"/api/accommodations{query}");
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("destinationId", body.RootElement.GetProperty("message").GetString());
        Assert.Equal(0, factory.Accommodations.Calls);
    }

    [Fact]
    public async Task The_list_is_rate_limited()
    {
        using var factory = new ApiFactory(permitLimit: 1);
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/accommodations?destinationId={Mostar}")).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await client.GetAsync($"/api/accommodations?destinationId={Mostar}")).StatusCode);
    }

    private sealed class ApiFactory(int permitLimit = 60) : TestApiFactory
    {
        public Accommodations Accommodations { get; } = new();

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.ConfigureAppConfiguration(configuration => configuration.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["RateLimiting:AccommodationsPermitLimit"] = permitLimit.ToString()
            }));
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IAccommodationService>();
                services.AddSingleton<IAccommodationService>(Accommodations);
            });
        }
    }

    private sealed class Accommodations : IAccommodationService
    {
        public int Calls { get; private set; }

        public Task<IReadOnlyList<AccommodationResponse>?> GetByDestinationAsync(Guid destinationId, CancellationToken cancellationToken)
        {
            Calls++;
            return Task.FromResult<IReadOnlyList<AccommodationResponse>?>(
                destinationId == Sarajevo
                    ? [new AccommodationResponse(Guid.NewGuid(), "Hotel Story", "hotel", 43.86, 18.43, "Ulica 4", "Opis", "Description",
                        new PricePerNightResponse(53, 184, true, new(2026, 12, 26), "https://example.com/p"), "https://example.com/", null, 0.6)]
                    : destinationId == Mostar ? [] : null);
        }
    }
}
