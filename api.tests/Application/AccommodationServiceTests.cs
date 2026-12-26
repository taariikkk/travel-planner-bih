using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

public sealed class AccommodationServiceTests
{
    private static readonly Guid Mostar = Guid.NewGuid();

    [Fact]
    public async Task An_unknown_destination_is_not_an_empty_list_and_never_reaches_the_provider()
    {
        var hotels = new Hotels();

        Assert.Null(await Service(hotels).GetByDestinationAsync(Guid.NewGuid(), default));
        Assert.Null(hotels.Query);
    }

    [Fact]
    public async Task The_provider_is_asked_with_the_centre_of_the_destination()
    {
        var hotels = new Hotels();

        Assert.Empty((await Service(hotels).GetByDestinationAsync(Mostar, default))!);
        Assert.Equal(new HotelQuery(Mostar, 43.3373, 17.815), hotels.Query);
    }

    [Fact]
    public async Task The_cheapest_comes_first_then_the_narrower_range_then_the_name()
    {
        var hotels = new Hotels(Hotel("D", 90, 100), Hotel("C", 80, 200), Hotel("B", 80, 120), Hotel("A", 80, 120));

        var result = await Service(hotels).GetByDestinationAsync(Mostar, default);

        Assert.Equal(["A", "B", "C", "D"], result!.Select(item => item.Name));
    }

    [Fact]
    public async Task Every_field_reaches_the_response()
    {
        var hotel = Hotel("Hotel Most", 80, 120.5m) with { Phone = "+387 36 000 000", DistanceKm = 0.4, ExternalId = "node/1" };

        var item = Assert.Single((await Service(new Hotels(hotel)).GetByDestinationAsync(Mostar, default))!);

        Assert.Equal((hotel.Id, "Hotel Most", "guesthouse"), (item.Id, item.Name, item.Type));
        Assert.Equal((43.34, 17.81, 0.4), (item.Latitude, item.Longitude, item.DistanceKm));
        Assert.Equal(("Ulica 1", "Opis bs", "Opis en"), (item.Address, item.DescriptionBs, item.DescriptionEn));
        Assert.Equal(new PricePerNightResponse(80, 120.5m, true, new(2026, 12, 26), "https://example.com/p"), item.PricePerNight);
        Assert.Equal(("https://example.com/", "+387 36 000 000"), (item.ContactLink, item.Phone));
        Assert.Equal("https://www.openstreetmap.org/node/1", item.SourceUrl);
        Assert.Equal("https://upload.wikimedia.org/a.jpg", item.ImageUrl);
        Assert.Equal(new ImageAttributionResponse("Autor", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:A.jpg",
            "https://creativecommons.org/licenses/by/4.0/"), item.ImageAttribution);
        Assert.Equal(("Alt bs", "Alt en"), (item.ImageAltBs, item.ImageAltEn));
    }

    // AGENTS.md: a photo is shown only with its full credit. A later provider may not send one.
    [Fact]
    public async Task A_photo_without_its_full_credit_is_left_out_together_with_its_description()
    {
        var hotel = Hotel("Hotel Most", 80, 120) with { ImageAuthor = null };

        var item = Assert.Single((await Service(new Hotels(hotel)).GetByDestinationAsync(Mostar, default))!);

        Assert.Null(item.ImageUrl);
        Assert.Null(item.ImageAttribution);
        Assert.Null(item.ImageAltBs);
        Assert.Null(item.ImageAltEn);
    }

    [Fact]
    public async Task An_object_that_is_not_on_OpenStreetMap_has_no_source_link()
    {
        var item = Assert.Single((await Service(new Hotels(Hotel("Hotel Most", 80, 120))).GetByDestinationAsync(Mostar, default))!);

        Assert.Null(item.SourceUrl);
    }

    private static AccommodationService Service(IHotelProvider hotels) => new(hotels, new Destinations());

    private static HotelData Hotel(string name, decimal min, decimal max) => new(Guid.NewGuid(), name, AccommodationType.Guesthouse,
        43.34, 17.81, "Ulica 1", "Opis bs", "Opis en", min, max, true, new(2026, 12, 26), "https://example.com/p",
        "https://example.com/", null, null, null, "https://upload.wikimedia.org/a.jpg", "Autor", "CC BY 4.0",
        "https://creativecommons.org/licenses/by/4.0/", "https://commons.wikimedia.org/wiki/File:A.jpg", "Alt bs", "Alt en");

    private sealed class Hotels(params HotelData[] items) : IHotelProvider
    {
        public HotelQuery? Query { get; private set; }

        public Task<IReadOnlyList<HotelData>> SearchAsync(HotelQuery query, CancellationToken cancellationToken)
        {
            Query = query;
            return Task.FromResult<IReadOnlyList<HotelData>>(items);
        }
    }

    private sealed class Destinations : IDestinationRepository
    {
        public Task<IReadOnlyList<Destination>> GetAllWithTranslationsAsync(CancellationToken cancellationToken) => throw new NotSupportedException();

        public Task<DestinationCentre?> FindCentreAsync(Guid id, CancellationToken cancellationToken) =>
            Task.FromResult(id == Mostar ? new DestinationCentre(43.3373, 17.815) : null);
    }
}
