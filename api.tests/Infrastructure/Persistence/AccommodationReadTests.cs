using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Infrastructure.Providers;
using TravelPlanner.Infrastructure.Repositories;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

/// <summary>What the page reads: the list of one destination, and the summary that comes with the destination itself.</summary>
public sealed class AccommodationReadTests
{
    private const double Latitude = 43.34, Longitude = 17.81;
    // Length of one degree of latitude near 43.4° N on the WGS84 spheroid, in kilometres.
    private const double KmPerDegreeLatitude = 111.08;

    [PostgisFact]
    public async Task The_provider_returns_only_active_objects_of_the_destination_with_their_distance()
    {
        await using var context = CreateContext();
        await using var transaction = await BeginAsync(context);
        var here = Destination(context, "here", Latitude, Longitude);
        var elsewhere = Destination(context, "elsewhere", Latitude, Longitude);
        var shown = Accommodation(context, here, "a", 80, Latitude + 0.01);
        shown.Phone = "+387 36 000 000";
        shown.ExternalId = "node/1";
        shown.Type = AccommodationType.Chalet;
        Accommodation(context, here, "hidden", 10).IsActive = false;
        Accommodation(context, elsewhere, "other", 20);
        await context.SaveChangesAsync();

        var hotel = Assert.Single(await new CuratedHotelProvider(context).SearchAsync(new(here.Id, Latitude, Longitude), default));

        Assert.InRange(hotel.DistanceKm!.Value, 0.01 * KmPerDegreeLatitude - 0.01, 0.01 * KmPerDegreeLatitude + 0.01);
        Assert.Equal(new HotelData(shown.Id, "Hotel a", AccommodationType.Chalet, Latitude + 0.01, Longitude, "Ulica 1", "Opis bs", "Opis en",
            80, 180, true, new(2026, 12, 26), "https://example.com/p", "https://example.com/", "+387 36 000 000", hotel.DistanceKm, "node/1"), hotel);
    }

    [PostgisFact]
    public async Task Without_a_centre_the_distance_is_unknown()
    {
        await using var context = CreateContext();
        await using var transaction = await BeginAsync(context);
        var here = Destination(context, "here", null, null);
        Accommodation(context, here, "a", 80);
        await context.SaveChangesAsync();

        Assert.Null(Assert.Single(await new CuratedHotelProvider(context).SearchAsync(new(here.Id, null, null), default)).DistanceKm);
    }

    [PostgisFact]
    public async Task The_centre_of_a_destination_is_found_by_its_id()
    {
        await using var context = CreateContext();
        await using var transaction = await BeginAsync(context);
        var here = Destination(context, "here", Latitude, Longitude);
        var unlocated = Destination(context, "unlocated", null, null);
        await context.SaveChangesAsync();
        var repository = new DestinationRepository(context);

        Assert.Equal(new DestinationCentre(Latitude, Longitude), await repository.FindCentreAsync(here.Id, default));
        Assert.Equal(new DestinationCentre(null, null), await repository.FindCentreAsync(unlocated.Id, default));
        Assert.Null(await repository.FindCentreAsync(Guid.NewGuid(), default));
    }

    [PostgisFact]
    public async Task A_destination_with_accommodation_reports_how_many_and_from_what_price()
    {
        await using var context = CreateContext();
        await using var transaction = await BeginAsync(context);
        var here = Destination(context, "here", Latitude, Longitude);
        Accommodation(context, Destination(context, "near", Latitude + 0.1, Longitude), "near", 20);
        Accommodation(context, here, "a", 80);
        Accommodation(context, here, "b", 51);
        Accommodation(context, here, "hidden", 10).IsActive = false;
        await context.SaveChangesAsync();

        Assert.Equal(new AccommodationSummaryResponse(2, 51), await SummaryAsync(context, here));
    }

    [PostgisFact]
    public async Task A_destination_without_accommodation_points_to_the_nearest_one_that_has_it()
    {
        await using var context = CreateContext();
        await using var transaction = await BeginAsync(context);
        var here = Destination(context, "here", Latitude, Longitude);
        Accommodation(context, here, "hidden", 10).IsActive = false;
        Destination(context, "empty", Latitude + 0.05, Longitude);
        Accommodation(context, Destination(context, "not-a-destination", Latitude + 0.06, Longitude, isDestination: false), "n", 20);
        Accommodation(context, Destination(context, "farther", Latitude + 0.3, Longitude), "f", 20);
        var nearest = Destination(context, "nearest", Latitude + 0.2, Longitude);
        Accommodation(context, nearest, "x", 20);
        await context.SaveChangesAsync();

        var summary = await SummaryAsync(context, here);

        Assert.Equal((0, null), (summary.Count, summary.FromKm));
        Assert.Equal((nearest.Slug, nearest.Name), (summary.Nearest!.Slug, summary.Nearest.Name));
        Assert.InRange(summary.Nearest.DistanceKm, 0.2 * KmPerDegreeLatitude - 0.1, 0.2 * KmPerDegreeLatitude + 0.1);
    }

    [PostgisFact]
    public async Task Farther_than_fifty_kilometres_or_without_coordinates_there_is_no_nearest_one()
    {
        await using var context = CreateContext();
        await using var transaction = await BeginAsync(context);
        var here = Destination(context, "here", Latitude, Longitude);
        var unlocated = Destination(context, "unlocated", null, null);
        Accommodation(context, Destination(context, "far", Latitude + 0.46, Longitude), "far", 20);
        await context.SaveChangesAsync();

        Assert.Equal(new AccommodationSummaryResponse(0), await SummaryAsync(context, here));
        Assert.Equal(new AccommodationSummaryResponse(0), await SummaryAsync(context, unlocated));
    }

    private static async Task<AccommodationSummaryResponse> SummaryAsync(ApplicationDbContext context, Destination destination)
    {
        context.ChangeTracker.Clear();
        return (await new DestinationDetailsRepository(context).GetBySlugAsync(destination.Slug, "bs", default))!.Accommodation!;
    }

    /// <summary>Empty copies of the two tables, so neither the seeded rows nor their order can change a result.</summary>
    private static async Task<IAsyncDisposable> BeginAsync(ApplicationDbContext context)
    {
        var transaction = await context.Database.BeginTransactionAsync();
        await context.Database.ExecuteSqlRawAsync("""
            CREATE TEMP TABLE "Destination" (LIKE public."Destination" INCLUDING ALL) ON COMMIT DROP;
            CREATE TEMP TABLE "Accommodation" (LIKE public."Accommodation" INCLUDING ALL) ON COMMIT DROP
            """);
        return transaction;
    }

    private static Destination Destination(ApplicationDbContext context, string key, double? latitude, double? longitude, bool isDestination = true)
    {
        var destination = new Destination
        {
            Id = Guid.NewGuid(), Name = $"Stay {key}", Slug = $"stay-{key}", Type = "grad", Source = "manual", Region = "Federacija BiH",
            Description = "Opis", BestTimeToVisit = "Ljeto", BudgetTier = "standard", SuggestedStayMinDays = 1, SuggestedStayMaxDays = 2,
            Latitude = latitude, Longitude = longitude, IsDestination = isDestination
        };
        context.Destinations.Add(destination);
        return destination;
    }

    private static Accommodation Accommodation(ApplicationDbContext context, Destination destination, string key, decimal price, double latitude = Latitude)
    {
        var accommodation = new Accommodation
        {
            Id = Guid.NewGuid(), DestinationId = destination.Id, ManualKey = $"stay-{key}", Name = $"Hotel {key}", Type = AccommodationType.Hotel,
            Location = new Point(Longitude, latitude) { SRID = 4326 }, Address = "Ulica 1", DescriptionBs = "Opis bs", DescriptionEn = "Opis en",
            PriceMinKM = price, PriceMaxKM = price + 100, PriceCheckedOn = new(2026, 12, 26), PriceSourceUrl = "https://example.com/p",
            ContactLink = "https://example.com/"
        };
        context.Accommodations.Add(accommodation);
        return accommodation;
    }

    private static ApplicationDbContext CreateContext() => new(new DbContextOptionsBuilder<ApplicationDbContext>()
        .UseNpgsql(Environment.GetEnvironmentVariable("TEST_POSTGIS_CONNECTION"), options => options.UseNetTopologySuite()).Options);
}
