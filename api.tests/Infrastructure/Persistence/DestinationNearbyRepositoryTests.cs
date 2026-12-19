using Microsoft.EntityFrameworkCore;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Infrastructure.Repositories;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

public sealed class DestinationNearbyRepositoryTests
{
    private const double OriginLatitude = 43.34;
    private const double OriginLongitude = 17.81;
    // Length of one degree of latitude near 43.4° N on the WGS84 spheroid, in kilometres.
    private const double KmPerDegreeLatitude = 111.08;

    [PostgisFact]
    public async Task Orders_by_distance_and_skips_ineligible_unlocated_and_origin_destinations()
    {
        await using var context = CreateContext();
        await using var transaction = await context.Database.BeginTransactionAsync();
        await CreateTempTableAsync(context);
        var origin = Add(context, "origin", OriginLatitude, OriginLongitude);
        var a = Add(context, "a", OriginLatitude + 0.09, OriginLongitude);
        var b = Add(context, "b", OriginLatitude + 0.36, OriginLongitude);
        Add(context, "c", OriginLatitude + 0.045, OriginLongitude, eligible: false);
        Add(context, "d", null, null);
        var e = Add(context, "e", OriginLatitude + 0.18, OriginLongitude);
        e.ImageUrl = "https://upload.wikimedia.org/e.jpg";
        e.ImageAuthor = "Author E";
        e.ImageLicense = "CC BY 4.0";
        var f = Add(context, "f", OriginLatitude + 0.27, OriginLongitude);
        f.ImageUrl = "https://upload.wikimedia.org/f.jpg";
        f.ImageAuthor = "Author F";
        f.ImageLicense = "CC BY-SA 4.0";
        f.ImageSourceUrl = "https://commons.wikimedia.org/wiki/File:F.jpg";
        await context.SaveChangesAsync();
        var repository = new DestinationNearbyRepository(context);

        var result = await repository.GetNearbyAsync(origin.Slug, 8, default);
        var limited = await repository.GetNearbyAsync(origin.Slug, 2, default);

        Assert.NotNull(result);
        Assert.Equal([a.Id, e.Id, f.Id, b.Id], result.Select(item => item.Id));
        Assert.Equal(result.OrderBy(item => item.DistanceKm).ThenBy(item => item.Name).ThenBy(item => item.Id), result);
        Assert.InRange(result[0].DistanceKm, 0.09 * KmPerDegreeLatitude - 0.5, 0.09 * KmPerDegreeLatitude + 0.5);
        Assert.InRange(result[3].DistanceKm, 0.36 * KmPerDegreeLatitude - 0.5, 0.36 * KmPerDegreeLatitude + 0.5);
        var withoutSource = Assert.Single(result, item => item.Id == e.Id);
        Assert.Null(withoutSource.ImageUrl);
        Assert.Null(withoutSource.ImageAttribution);
        var attributed = Assert.Single(result, item => item.Id == f.Id);
        Assert.Equal(f.ImageUrl, attributed.ImageUrl);
        Assert.Equal(new ImageAttributionResponse("Author F", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:F.jpg"),
            attributed.ImageAttribution);
        Assert.Equal("grad", attributed.Type);
        Assert.Equal("Federacija BiH", attributed.Region);
        Assert.NotNull(limited);
        Assert.Equal([a.Id, e.Id], limited.Select(item => item.Id));
        await transaction.RollbackAsync();
    }

    [PostgisFact]
    public async Task Distinguishes_an_unknown_slug_from_an_origin_without_coordinates()
    {
        await using var context = CreateContext();
        await using var transaction = await context.Database.BeginTransactionAsync();
        await CreateTempTableAsync(context);
        var unlocated = Add(context, "unlocated", null, null);
        Add(context, "near", OriginLatitude, OriginLongitude);
        await context.SaveChangesAsync();
        var repository = new DestinationNearbyRepository(context);

        var missing = await repository.GetNearbyAsync($"missing-{Guid.NewGuid():N}", 4, default);
        var empty = await repository.GetNearbyAsync(unlocated.Slug, 4, default);

        Assert.Null(missing);
        Assert.NotNull(empty);
        Assert.Empty(empty);
        await transaction.RollbackAsync();
    }

    private static Task CreateTempTableAsync(ApplicationDbContext context) => context.Database.ExecuteSqlRawAsync("""
        CREATE TEMP TABLE "Destination" (LIKE public."Destination" INCLUDING ALL) ON COMMIT DROP
        """);

    private static Destination Add(ApplicationDbContext context, string key, double? latitude, double? longitude, bool eligible = true)
    {
        var destination = new Destination
        {
            Id = Guid.NewGuid(), Name = $"Nearby {key}", Slug = $"nearby-{key}-{Guid.NewGuid():N}", Type = "grad",
            Source = "manual", Region = "Federacija BiH", Description = "Opis", BestTimeToVisit = "Ljeto",
            BudgetTier = "standard", SuggestedStayMinDays = 1, SuggestedStayMaxDays = 2,
            Latitude = latitude, Longitude = longitude, IsRecommendationEligible = eligible
        };
        context.Destinations.Add(destination);
        return destination;
    }

    private static ApplicationDbContext CreateContext() => new(new DbContextOptionsBuilder<ApplicationDbContext>()
        .UseNpgsql(Environment.GetEnvironmentVariable("TEST_POSTGIS_CONNECTION"), options => options.UseNetTopologySuite()).Options);
}
