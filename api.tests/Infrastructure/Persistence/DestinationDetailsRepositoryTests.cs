using TravelPlanner.Application.DTOs;
using Microsoft.EntityFrameworkCore;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Infrastructure.Repositories;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

public sealed class DestinationDetailsRepositoryTests
{
    [PostgisFact]
    public async Task Maps_the_curated_layer_of_a_destination()
    {
        await using var context = CreateContext();
        await using var transaction = await context.Database.BeginTransactionAsync();
        var folder = Path.Combine(AppContext.BaseDirectory, "SeedData", CuratedDestinations.FolderName);
        var record = CuratedDestinations.ParseFiles(CuratedDestinations.ReadFiles(folder)).Single(item => item.Slug == "mostar");
        record.ApplyTo(await context.Destinations.Include(item => item.Translations).SingleAsync(item => item.Slug == "mostar"));
        await context.SaveChangesAsync();
        context.ChangeTracker.Clear();
        var repository = new DestinationDetailsRepository(context);

        var english = await repository.GetBySlugAsync("mostar", "en", default);
        var bosnian = await repository.GetBySlugAsync("mostar", "bs", default);

        Assert.NotNull(english);
        Assert.Equal("grad", english.Type);
        Assert.Equal(["spring", "autumn"], english.BestSeasons);
        Assert.Equal([4, 5, 9, 10], english.BestMonths);
        Assert.Equal((1, 2, 2), (english.SuggestedStayMinDays, english.SuggestedStayMaxDays, english.SuggestedStayRecommendedDays));
        Assert.Equal(new KmRangeResponse(45, 80), english.DailyBudget!.Total);
        Assert.Equal(["accommodation", "transport", "activities"], english.DailyBudget.Excludes);
        Assert.Equal("https://unsplash.com/license", english.ImageAttribution!.LicenseUrl);
        Assert.Equal(record.Image!.AltEn, english.ImageAlt);
        Assert.Equal(record.DescriptionEn, english.Description);
        Assert.Null(english.DescriptionAttribution);
        Assert.Equal("en", english.BestTimeToVisitLanguage);
        Assert.NotNull(bosnian);
        Assert.Equal(record.Image.AltBs, bosnian.ImageAlt);
        Assert.Equal("bs", bosnian.BestTimeToVisitLanguage);
    }

    [PostgisFact]
    public async Task Imported_destination_without_translation_reports_bosnian_best_time()
    {
        await using var context = CreateContext();
        await using var transaction = await context.Database.BeginTransactionAsync();
        var slug = $"imported-{Guid.NewGuid():N}";
        context.Destinations.Add(new Destination
        {
            Id = Guid.NewGuid(), Name = "Imported test", Slug = slug, Type = "selo", Source = "wikidata",
            ExternalId = $"Q{Random.Shared.Next(1_000_000, 9_999_999)}", Region = "Federacija BiH",
            Description = "Opis", DescriptionLanguage = "bs", BestTimeToVisit = "proljeće-jesen",
            BudgetTier = "standard", SuggestedStayMinDays = 1, SuggestedStayMaxDays = 2,
            BestSeasons = ["spring", "summer", "autumn"], Tags = ["priroda"]
        });
        await context.SaveChangesAsync();

        var details = await new DestinationDetailsRepository(context).GetBySlugAsync(slug, "en", default);

        Assert.NotNull(details);
        Assert.Equal("proljeće-jesen", details.BestTimeToVisit);
        Assert.Equal("bs", details.BestTimeToVisitLanguage);
        Assert.Equal("selo", details.Type);
        await transaction.RollbackAsync();
    }

    private static ApplicationDbContext CreateContext() => new(new DbContextOptionsBuilder<ApplicationDbContext>()
        .UseNpgsql(Environment.GetEnvironmentVariable("TEST_POSTGIS_CONNECTION"), options => options.UseNetTopologySuite()).Options);
}
