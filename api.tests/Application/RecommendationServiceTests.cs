using System.ComponentModel.DataAnnotations;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

public sealed class RecommendationServiceTests
{
    [Fact]
    public async Task Recommend_scores_normalized_matching_tags_and_exposes_structured_reasons()
    {
        var user = new User { Id = Guid.NewGuid(), Preferences = [" planina ", "priroda"] };
        var service = CreateService(user,
        [
            Destination("Bjelašnica", ["Planina", "priroda", "avantura"], "standard", 2, 3, ["summer"])
        ]);

        var result = await service.RecommendAsync(user.Id, new("standard", 3, "summer", "bs"), CancellationToken.None);

        var recommendation = Assert.Single(result!);
        Assert.Equal("bjelasnica", recommendation.Slug);
        Assert.Equal(15, recommendation.Score);
        Assert.Equal(["Planina", "priroda"], recommendation.Reasons.MatchingTags);
        Assert.True(recommendation.Reasons.MatchesSeason);
        Assert.True(recommendation.Reasons.MatchesBudget);
        Assert.True(recommendation.Reasons.MatchesDuration);
    }

    [Fact]
    public async Task Recommend_applies_season_budget_and_duration_weights_independently()
    {
        var user = new User { Id = Guid.NewGuid() };
        var service = CreateService(user,
        [
            Destination("Sezona", [], "premium", 7, 8, ["summer"]),
            Destination("Budžet", [], "standard", 7, 8, ["winter"]),
            Destination("Trajanje", [], "premium", 2, 4, ["winter"])
        ]);

        var result = await service.RecommendAsync(user.Id, new("standard", 3, "summer", "bs"), CancellationToken.None);

        var scores = result!.ToDictionary(item => item.Name, item => item.Score);
        Assert.Equal(3, scores["Sezona"]);
        Assert.Equal(2, scores["Budžet"]);
        Assert.Equal(2, scores["Trajanje"]);
    }

    [Fact]
    public async Task Recommend_orders_by_score_and_uses_a_deterministic_order_for_ties()
    {
        var user = new User { Id = Guid.NewGuid(), Preferences = ["historija"] };
        var service = CreateService(user,
        [
            Destination("Zeta", ["historija"], "premium", 7, 8, ["summer"]),
            Destination("Alfa", ["historija"], "premium", 7, 8, ["summer"]),
            Destination("Beta", ["historija"], "standard", 7, 8, ["winter"]),
            Destination("Gama", [], "premium", 7, 8, ["summer"])
        ]);

        var result = await service.RecommendAsync(user.Id, new("standard", 3, "summer", "bs"), CancellationToken.None);

        var recommendations = result!;
        Assert.Equal(["Alfa", "Zeta", "Beta", "Gama"], recommendations.Select(item => item.Name));
        Assert.Equal([7, 7, 6, 3], recommendations.Select(item => item.Score));
    }

    [Fact]
    public async Task Recommend_scores_the_interests_of_the_request_instead_of_the_profile()
    {
        var user = new User { Id = Guid.NewGuid(), Preferences = ["planina"] };
        var service = CreateService(user,
        [
            Destination("Jahorina", ["planina"], "premium", 7, 8, ["winter"]),
            Destination("Trebinje", ["Vino", "rijeka"], "premium", 7, 8, ["winter"])
        ]);

        var result = await service.RecommendAsync(user.Id, new("standard", 3, "summer", "bs", [" VINO ", "vino"]), CancellationToken.None);

        Assert.Equal(["Trebinje", "Jahorina"], result!.Select(item => item.Name));
        Assert.Equal([4, 0], result!.Select(item => item.Score));
        Assert.Equal(["Vino"], result![0].Reasons.MatchingTags);
    }

    [Fact]
    public async Task Recommend_counts_no_interests_when_the_request_says_there_are_none()
    {
        var user = new User { Id = Guid.NewGuid(), Preferences = ["planina"] };
        var service = CreateService(user, [Destination("Jahorina", ["planina"], "standard", 2, 4, ["summer"])]);

        var result = await service.RecommendAsync(user.Id, new("standard", 3, "summer", "bs", []), CancellationToken.None);

        var recommendation = Assert.Single(result!);
        Assert.Equal(7, recommendation.Score);
        Assert.Empty(recommendation.Reasons.MatchingTags);
    }

    [Fact]
    public async Task Recommend_puts_a_place_that_matches_an_interest_before_a_better_scored_one_that_matches_none()
    {
        var user = new User { Id = Guid.NewGuid() };
        var service = CreateService(user,
        [
            Destination("Bijeljina", ["grad"], "standard", 1, 3, ["summer"]),
            Destination("Trebinje", ["vino"], "premium", 7, 8, ["winter"])
        ]);

        var result = await service.RecommendAsync(user.Id, new("standard", 3, "summer", "bs", ["vino"]), CancellationToken.None);

        Assert.Equal(["Trebinje", "Bijeljina"], result!.Select(item => item.Name));
        Assert.Equal([4, 7], result!.Select(item => item.Score));
    }

    [Fact]
    public async Task Recommend_puts_the_place_with_more_matched_interests_first_when_scores_are_equal()
    {
        var user = new User { Id = Guid.NewGuid() };
        var service = CreateService(user,
        [
            Destination("Alfa", ["rijeka"], "standard", 2, 4, ["winter"]),
            Destination("Zeta", ["rijeka", "vino"], "premium", 7, 8, ["winter"])
        ]);

        var result = await service.RecommendAsync(user.Id, new("standard", 3, "summer", "bs", ["rijeka", "vino"]), CancellationToken.None);

        Assert.Equal(["Zeta", "Alfa"], result!.Select(item => item.Name));
        Assert.Equal([8, 8], result!.Select(item => item.Score));
    }

    [Theory]
    [InlineData("spring")]
    [InlineData("summer")]
    [InlineData("autumn")]
    [InlineData("winter")]
    public async Task The_sea_leads_to_Neum_in_every_season(string season)
    {
        var folder = Path.Combine(AppContext.BaseDirectory, "SeedData", CuratedDestinations.FolderName);
        var shipped = CuratedDestinations.ParseFiles(CuratedDestinations.ReadFiles(folder)).Select(record =>
        {
            var destination = new Destination { Id = Guid.NewGuid() };
            record.ApplyTo(destination);
            return destination;
        }).ToArray();
        var user = new User { Id = Guid.NewGuid() };

        var result = await CreateService(user, shipped).RecommendAsync(user.Id, new("standard", 3, season, "bs", ["more"]), CancellationToken.None);

        Assert.Equal("Neum", result![0].Name);
        // Outside the summer the page has to say so instead of praising the season.
        Assert.Equal(season == "summer", result[0].Reasons.MatchesSeason);
        Assert.Equal([6, 7, 8, 9], result[0].BestMonths);
    }

    [Fact]
    public async Task Recommend_returns_curated_zero_score_results_when_user_has_no_matching_preferences()
    {
        var user = new User { Id = Guid.NewGuid(), Preferences = ["vino"] };
        var service = CreateService(user,
        [
            Destination("Zeta", ["priroda"], "premium", 7, 8, ["winter"]),
            Destination("Alfa", ["historija"], "premium", 7, 8, ["winter"])
        ]);

        var result = await service.RecommendAsync(user.Id, new("standard", 3, "summer", "en"), CancellationToken.None);

        var recommendations = result!;
        Assert.Equal(["Alfa", "Zeta"], recommendations.Select(item => item.Name));
        Assert.All(recommendations, item =>
        {
            Assert.Equal(0, item.Score);
            Assert.Empty(item.Reasons.MatchingTags);
            Assert.False(item.Reasons.MatchesSeason);
            Assert.False(item.Reasons.MatchesBudget);
            Assert.False(item.Reasons.MatchesDuration);
        });
    }

    [Fact]
    public async Task Recommend_uses_non_interest_criteria_when_user_selected_no_interests()
    {
        var user = new User { Id = Guid.NewGuid(), Preferences = [] };
        var service = CreateService(user,
        [
            Destination("Mostar", ["historija"], "standard", 2, 3, ["summer"])
        ]);

        var result = await service.RecommendAsync(user.Id, new("standard", 3, "summer", "bs"), CancellationToken.None);

        var recommendation = Assert.Single(result!);
        Assert.Equal(7, recommendation.Score);
        Assert.Empty(recommendation.Reasons.MatchingTags);
        Assert.True(recommendation.Reasons.MatchesSeason);
        Assert.True(recommendation.Reasons.MatchesBudget);
        Assert.True(recommendation.Reasons.MatchesDuration);
    }

    [Fact]
    public async Task Recommend_returns_localized_translation_and_only_top_five()
    {
        var user = new User { Id = Guid.NewGuid(), Preferences = ["historija"] };
        var destinations = Enumerable.Range(1, 6).Select(index => Destination($"Grad {index}", ["historija"], "standard", 1, 4, ["summer"])).ToList();
        destinations[0].Translations = [new() { LanguageCode = "en", Description = "English description", BestTimeToVisit = "Summer" }];
        var service = CreateService(user, destinations);

        var result = await service.RecommendAsync(user.Id, new("standard", 2, "summer", "en"), CancellationToken.None);

        Assert.NotNull(result);
        Assert.Equal(5, result.Count);
        Assert.Equal("English description", result[0].Description);
    }

    [Fact]
    public async Task Recommend_excludes_destinations_that_failed_import_quality_control()
    {
        var user = new User { Id = Guid.NewGuid(), Preferences = ["historija"] };
        var eligible = Destination("Dovoljna", ["historija"], "standard", 1, 3, ["summer"]);
        var insufficient = Destination("Nedovoljna", ["historija"], "standard", 1, 3, ["summer"]);
        insufficient.IsRecommendationEligible = false;
        var service = CreateService(user, [insufficient, eligible]);

        var result = await service.RecommendAsync(user.Id, new("standard", 2, "summer", "bs"), default);

        Assert.Equal("Dovoljna", Assert.Single(result!).Name);
    }

    [Fact]
    public async Task Recommend_carries_type_location_and_credited_image()
    {
        var user = new User { Id = Guid.NewGuid() };
        var destination = Destination("Jajce", [], "standard", 2, 3, ["summer"]);
        destination.Type = "city";
        destination.Latitude = 44.34;
        destination.Longitude = 17.27;
        destination.ImageUrl = "https://upload.wikimedia.org/jajce.jpg";
        destination.ImageAuthor = "Autor";
        destination.ImageLicense = "CC BY-SA 4.0";
        destination.ImageSourceUrl = "https://commons.wikimedia.org/wiki/File:Jajce.jpg";
        var service = CreateService(user, [destination]);

        var recommendation = Assert.Single((await service.RecommendAsync(user.Id, new("standard", 3, "summer", "bs"), CancellationToken.None))!);

        Assert.Equal("city", recommendation.Type);
        Assert.Equal(44.34, recommendation.Latitude);
        Assert.Equal(17.27, recommendation.Longitude);
        Assert.Equal("https://upload.wikimedia.org/jajce.jpg", recommendation.ImageUrl);
        Assert.Equal(new ImageAttributionResponse("Autor", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Jajce.jpg"), recommendation.ImageAttribution);
    }

    [Fact]
    public async Task Recommend_omits_image_credit_that_is_incomplete_and_unknown_location()
    {
        var user = new User { Id = Guid.NewGuid() };
        var destination = Destination("Neum", [], "standard", 2, 3, ["summer"]);
        destination.ImageUrl = "https://upload.wikimedia.org/neum.jpg";
        destination.ImageAuthor = "Autor";
        var service = CreateService(user, [destination]);

        var recommendation = Assert.Single((await service.RecommendAsync(user.Id, new("standard", 3, "summer", "bs"), CancellationToken.None))!);

        Assert.Null(recommendation.ImageAttribution);
        Assert.Null(recommendation.Latitude);
        Assert.Null(recommendation.Longitude);
    }

    [Fact]
    public async Task Recommend_tells_how_many_days_people_usually_stay()
    {
        var user = new User { Id = Guid.NewGuid() };
        var service = CreateService(user, [Destination("Neum", [], "standard", 3, 5, ["summer"])]);

        var recommendation = Assert.Single((await service.RecommendAsync(user.Id, new("standard", 1, "summer", "bs"), CancellationToken.None))!);

        Assert.Equal(new SuggestedStayResponse(3, 5), recommendation.Stay);
    }

    [Fact]
    public async Task Recommend_lists_every_best_season_once()
    {
        var user = new User { Id = Guid.NewGuid() };
        var service = CreateService(user, [Destination("Konjic", [], "standard", 1, 3, ["spring", "summer", "autumn", "spring", "summer", "autumn"])]);

        var recommendation = Assert.Single((await service.RecommendAsync(user.Id, new("standard", 3, "winter", "bs"), CancellationToken.None))!);

        Assert.Equal(["spring", "summer", "autumn"], recommendation.BestSeasons);
    }

    [Theory]
    [InlineData("bs", "Stari most nad Neretvom")]
    [InlineData("en", "The Old Bridge over the Neretva")]
    public async Task Recommend_describes_a_curated_photo_in_the_language_of_the_page(string language, string expected)
    {
        var user = new User { Id = Guid.NewGuid() };
        var service = CreateService(user, [WithPhoto(Destination("Mostar", [], "standard", 1, 2, ["spring"]))]);

        var recommendation = Assert.Single((await service.RecommendAsync(user.Id, new("standard", 2, "spring", language), CancellationToken.None))!);

        Assert.Equal(expected, recommendation.ImageAlt);
    }

    [Fact]
    public async Task Recommend_does_not_describe_a_photo_that_is_imported_or_has_no_credit()
    {
        var user = new User { Id = Guid.NewGuid() };
        var imported = WithPhoto(Destination("Konjic", [], "standard", 1, 3, ["spring"]));
        imported.Translations = [];
        var uncredited = WithPhoto(Destination("Mostar", [], "standard", 1, 2, ["spring"]));
        uncredited.ImageLicense = null;
        var service = CreateService(user, [imported, uncredited]);

        var result = await service.RecommendAsync(user.Id, new("standard", 2, "spring", "bs"), CancellationToken.None);

        Assert.Equal([null, null], result!.Select(item => item.ImageAlt));
    }

    [Fact]
    public async Task Recommend_attributes_an_imported_wikipedia_description_in_the_language_shown()
    {
        var user = new User { Id = Guid.NewGuid() };
        var destination = Destination("Una", [], "standard", 2, 3, ["summer"]);
        destination.Source = "wikidata";
        destination.DescriptionEn = "English text";
        destination.DescriptionLicense = "CC BY-SA 4.0";
        destination.DescriptionSourceUrl = "https://bs.wikipedia.org/wiki/Una";
        destination.DescriptionEnLicense = "CC BY-SA 4.0";
        destination.DescriptionEnSourceUrl = "https://en.wikipedia.org/wiki/Una";
        var service = CreateService(user, [destination]);

        var bosnian = Assert.Single((await service.RecommendAsync(user.Id, new("standard", 3, "summer", "bs"), CancellationToken.None))!);
        var english = Assert.Single((await service.RecommendAsync(user.Id, new("standard", 3, "summer", "en"), CancellationToken.None))!);

        Assert.Equal(new TextAttributionResponse("CC BY-SA 4.0", "https://bs.wikipedia.org/wiki/Una"), bosnian.DescriptionAttribution);
        Assert.Equal("English text", english.Description);
        Assert.Equal(new TextAttributionResponse("CC BY-SA 4.0", "https://en.wikipedia.org/wiki/Una"), english.DescriptionAttribution);
    }

    [Fact]
    public async Task Recommend_does_not_attribute_curated_descriptions()
    {
        var user = new User { Id = Guid.NewGuid() };
        var destination = Destination("Mostar", [], "standard", 2, 3, ["summer"]);
        destination.Source = "manual";
        var service = CreateService(user, [destination]);

        var recommendation = Assert.Single((await service.RecommendAsync(user.Id, new("standard", 3, "summer", "bs"), CancellationToken.None))!);

        Assert.Null(recommendation.DescriptionAttribution);
    }

    [Theory]
    [InlineData("luxury", 3, "summer", "bs")]
    [InlineData("standard", 0, "summer", "bs")]
    [InlineData("standard", 3, "monsoon", "bs")]
    [InlineData("standard", 3, "summer", "de")]
    [InlineData(null, 3, "summer", "bs")]
    [InlineData("standard", 3, null, "bs")]
    [InlineData("standard", 3, "summer", null)]
    public async Task Recommend_rejects_invalid_request(string? budget, int days, string? season, string? language)
    {
        var user = new User { Id = Guid.NewGuid() };
        var service = CreateService(user, []);

        await Assert.ThrowsAsync<ValidationException>(() => service.RecommendAsync(user.Id, new(budget!, days, season!, language!), CancellationToken.None));
    }

    public static TheoryData<string[]> InvalidInterests => new()
    {
        Enumerable.Range(1, 21).Select(index => $"interes-{index}").ToArray(),
        new[] { "vino", " " },
        new[] { new string('a', 51) },
        new[] { (string)null! }
    };

    [Theory]
    [MemberData(nameof(InvalidInterests))]
    public async Task Recommend_rejects_too_many_blank_or_long_interests(string[] interests)
    {
        var user = new User { Id = Guid.NewGuid() };
        var service = CreateService(user, []);

        await Assert.ThrowsAsync<ValidationException>(() =>
            service.RecommendAsync(user.Id, new("standard", 3, "summer", "bs", interests), CancellationToken.None));
    }

    private static RecommendationService CreateService(User user, IReadOnlyList<Destination> destinations) => new(new Users(user), new Destinations(destinations));

    private static Destination Destination(string name, List<string> tags, string budget, int minDays, int maxDays, List<string> seasons) => new()
    {
        Id = Guid.NewGuid(), Slug = name.ToLowerInvariant().Replace("š", "s").Replace("ž", "z").Replace("ć", "c").Replace("č", "c"), Name = name, Region = "BiH", Description = "Opis", BestTimeToVisit = "Ljeto", Tags = tags,
        BudgetTier = budget, SuggestedStayMinDays = minDays, SuggestedStayMaxDays = maxDays, BestSeasons = seasons
    };

    private static Destination WithPhoto(Destination destination)
    {
        destination.ImageUrl = "https://images.unsplash.com/photo-1";
        destination.ImageAuthor = "Autor";
        destination.ImageLicense = "Unsplash License";
        destination.ImageSourceUrl = "https://unsplash.com/photos/1";
        destination.Translations =
        [
            new() { LanguageCode = "bs", Description = "Opis", BestTimeToVisit = "", ImageAlt = "Stari most nad Neretvom" },
            new() { LanguageCode = "en", Description = "Description", BestTimeToVisit = "", ImageAlt = "The Old Bridge over the Neretva" }
        ];
        return destination;
    }

    private sealed class Users(User user) : IUserRepository
    {
        public Task<User?> GetByEmailAsync(string normalizedEmail, CancellationToken cancellationToken) => Task.FromResult<User?>(user);
        public Task<User?> GetByIdAsync(Guid id, CancellationToken cancellationToken) => Task.FromResult<User?>(user.Id == id ? user : null);
        public Task AddAsync(User newUser, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task SaveChangesAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }

    private sealed class Destinations(IReadOnlyList<Destination> values) : IDestinationRepository
    {
        public Task<IReadOnlyList<Destination>> GetAllWithTranslationsAsync(CancellationToken cancellationToken) => Task.FromResult(values);
        public Task<DestinationCentre?> FindCentreAsync(Guid id, CancellationToken cancellationToken) => throw new NotSupportedException();
    }
}
