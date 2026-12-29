using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using TravelPlanner.Application.Services;
using TravelPlanner.Api.Infrastructure.Persistence;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

public sealed class DestinationImportServiceTests
{
    private static readonly DateTimeOffset Now = new(2026, 9, 20, 12, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task Import_maps_data_defaults_attribution_and_diacritic_free_slug()
    {
        var repository = new ImportRepository();
        var service = CreateService(repository, Data(name: "Đurđevik Čaršija"));

        var result = await service.ImportAsync("Q123", default);

        Assert.True(result.IsSuccess);
        Assert.Equal("djurdjevik-carsija", result.Slug);
        var destination = Assert.Single(repository.Items);
        Assert.Equal("grad", destination.Type);
        Assert.Equal("Kanton test", destination.Region);
        Assert.Equal(518, destination.ElevationM);
        Assert.Equal(43.859, destination.Latitude);
        Assert.Equal(18.429, destination.Longitude);
        Assert.Equal(275524, destination.Population);
        Assert.Equal("Bosanski dovoljno dug opis", destination.Description);
        Assert.Equal("English sufficient description", destination.DescriptionEn);
        Assert.Equal("https://bs.wikipedia.test/Test", destination.DescriptionSourceUrl);
        Assert.Equal("CC BY-SA", destination.DescriptionLicense);
        Assert.Equal("CC BY-SA", destination.DescriptionEnLicense);
        Assert.Equal("https://images.test/test.jpg", destination.ImageUrl);
        Assert.Equal("wikidata", destination.Source);
        Assert.Equal("Q123", destination.ExternalId);
        Assert.Equal(Now, destination.ImportedAt);
        Assert.Equal(["grad", "kultura"], destination.Tags);
        Assert.Equal("standard", destination.BudgetTier);
        Assert.True(destination.IsRecommendationEligible);
    }

    [Fact]
    public async Task Entity_that_is_not_a_destination_is_stored_but_excluded_from_recommendations()
    {
        var repository = new ImportRepository();
        var service = CreateService(repository, Data(name: "Gradski stadion") with { Type = "ostalo", IsDestination = false });

        await service.ImportAsync("Q621027", default);

        Assert.False(Assert.Single(repository.Items).IsRecommendationEligible);
    }

    [Fact]
    public async Task Refresh_excludes_an_eligible_record_that_is_no_longer_a_destination()
    {
        var existing = ExistingDestination("Q1430945", "medjunarodni-aerodrom-banja-luka");
        existing.ImportedAt = Now.AddDays(-30);
        existing.IsRecommendationEligible = true;
        var repository = new ImportRepository([existing]);
        var service = CreateService(repository, Data() with { Type = "ostalo", IsDestination = false });

        await service.ImportAsync("Q1430945", default);

        Assert.False(existing.IsRecommendationEligible);
    }

    [Fact]
    public async Task Refresh_keeps_a_manual_eligibility_of_a_non_destination()
    {
        var existing = ExistingDestination("Q700", "rucno-odobreno");
        existing.ImportedAt = Now.AddDays(-30);
        existing.IsRecommendationEligible = true;
        existing.ManualOverrideFields = [nameof(Destination.IsRecommendationEligible)];
        var repository = new ImportRepository([existing]);
        var service = CreateService(repository, Data() with { IsDestination = false });

        await service.ImportAsync("Q700", default);

        Assert.True(existing.IsRecommendationEligible);
    }

    [Fact]
    public async Task Refresh_never_excludes_a_curated_destination()
    {
        // A curated row is editorial as a whole, even one without per-field flags (written before the curated JSON layer).
        var existing = ExistingDestination("Q258429", "jajce");
        existing.Source = "manual";
        existing.ImportedAt = Now.AddDays(-30);
        existing.IsRecommendationEligible = true;
        var repository = new ImportRepository([existing]);
        var service = CreateService(repository, Data() with { IsDestination = false });

        await service.ImportAsync("Q258429", default);

        Assert.True(existing.IsRecommendationEligible);
    }

    [Fact]
    public async Task Import_marks_an_entity_that_is_not_a_destination_so_search_leaves_it_out()
    {
        var repository = new ImportRepository();
        var service = CreateService(repository, Data(name: "Regija Bijeljina") with { Type = "ostalo", IsDestination = false });

        await service.ImportAsync("Q957111", default);

        var destination = Assert.Single(repository.Items);
        Assert.False(destination.IsDestination);
        Assert.False(destination.IsRecommendationEligible);
    }

    [Fact]
    public async Task Import_of_a_destination_keeps_it_in_search()
    {
        var repository = new ImportRepository();
        var service = CreateService(repository);

        await service.ImportAsync("Q123", default);

        Assert.True(Assert.Single(repository.Items).IsDestination);
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    public async Task Refresh_follows_the_Wikidata_classes_for_whether_a_record_is_a_destination(bool stored, bool imported)
    {
        var existing = ExistingDestination("Q12756633", "grad-konjic");
        existing.ImportedAt = Now.AddDays(-30);
        existing.IsDestination = stored;
        var repository = new ImportRepository([existing]);
        var service = CreateService(repository, Data() with { IsDestination = imported });

        await service.ImportAsync("Q12756633", default);

        Assert.Equal(imported, existing.IsDestination);
    }

    [Fact]
    public async Task Refresh_keeps_a_curated_record_a_destination()
    {
        var existing = ExistingDestination("Q258429", "jajce");
        existing.Source = "manual";
        existing.ImportedAt = Now.AddDays(-30);
        var repository = new ImportRepository([existing]);
        var service = CreateService(repository, Data() with { IsDestination = false });

        await service.ImportAsync("Q258429", default);

        Assert.True(existing.IsDestination);
    }

    [Fact]
    public async Task Refresh_keeps_a_manual_decision_that_a_record_is_not_a_destination()
    {
        // Real case: "Banja Luka incident" (Q1984410) is a dogfight (Q830494), a class no exclusion list names.
        var existing = ExistingDestination("Q1984410", "banja-luka-incident");
        existing.ImportedAt = Now.AddDays(-30);
        existing.IsDestination = false;
        existing.ManualOverrideFields = [nameof(Destination.IsDestination)];
        var repository = new ImportRepository([existing]);
        var service = CreateService(repository, Data() with { IsDestination = true });

        await service.ImportAsync("Q1984410", default);

        Assert.False(existing.IsDestination);
    }

    [Fact]
    public async Task Manual_layer_can_mark_an_imported_record_as_not_a_destination()
    {
        var repository = new ImportRepository();
        var overrides = new FixedOverrides(new ManualDestinationOverride("Q13081337", null, null, null, IsDestination: false));
        var service = CreateService(repository, Data(name: "Banja Luka College"), overrides: overrides);

        await service.ImportAsync("Q13081337", default);

        var destination = Assert.Single(repository.Items);
        Assert.False(destination.IsDestination);
        // Not a destination is never recommended, and the import must not recompute that.
        Assert.False(destination.IsRecommendationEligible);
        Assert.Equal([nameof(Destination.IsDestination), nameof(Destination.IsRecommendationEligible)], destination.ManualOverrideFields);
    }

    [Fact]
    public async Task Import_applies_the_manual_layer_for_the_qid_and_marks_its_fields_manual()
    {
        // Real case: Konjic (Q974745) is only a "human settlement" on Wikidata, a class villages share.
        var repository = new ImportRepository();
        var overrides = new FixedOverrides(new ManualDestinationOverride("Q974745", "grad", ["grad", "kultura"], null));
        var service = CreateService(repository, Data(name: "Konjic") with { Type = "ostalo" }, overrides: overrides);

        await service.ImportAsync("Q974745", default);

        var destination = Assert.Single(repository.Items);
        Assert.Equal("grad", destination.Type);
        Assert.Equal(["grad", "kultura"], destination.Tags);
        Assert.True(destination.IsRecommendationEligible);
        Assert.Equal("wikidata", destination.Source);
        Assert.Equal([nameof(Destination.Type), nameof(Destination.Tags)], destination.ManualOverrideFields);
    }

    [Fact]
    public async Task Manual_layer_can_exclude_an_imported_destination_from_recommendations()
    {
        var repository = new ImportRepository();
        var overrides = new FixedOverrides(new ManualDestinationOverride("Q1270190", null, null, false));
        var service = CreateService(repository, Data(name: "Centar"), overrides: overrides);

        await service.ImportAsync("Q1270190", default);

        var destination = Assert.Single(repository.Items);
        Assert.False(destination.IsRecommendationEligible);
        Assert.Equal("grad", destination.Type);
        Assert.Equal([nameof(Destination.IsRecommendationEligible)], destination.ManualOverrideFields);
    }

    [Fact]
    public async Task Slug_collision_uses_region_then_qid_and_existing_slug_is_stable()
    {
        var repository = new ImportRepository(
        [ExistingDestination("Q1", "bjelasnica"), ExistingDestination("Q2", "bjelasnica-kanton-test")]);
        var service = CreateService(repository, Data(name: "Bjelašnica"));

        var result = await service.ImportAsync("Q333", default);

        Assert.Equal("bjelasnica-q333", result.Slug);
        var imported = repository.Items.Single(item => item.ExternalId == "Q333");
        imported.ImportedAt = Now.AddDays(-30);
        imported.Name = "Promijenjen naziv";
        await service.ImportAsync("Q333", default);
        Assert.Equal("bjelasnica-q333", imported.Slug);
    }

    [Fact]
    public async Task Refresh_never_overwrites_manual_fields_including_english_description()
    {
        var existing = ExistingDestination("Q444", "rucni-slug");
        existing.Source = "manual";
        existing.ImportedAt = Now.AddDays(-30);
        existing.Description = "Ručni opis";
        existing.DescriptionEn = "Manual description";
        existing.DescriptionSourceUrl = "https://manual.test/bs";
        existing.DescriptionEnSourceUrl = "https://manual.test/en";
        existing.DescriptionLicense = "Ručna licenca";
        existing.DescriptionEnLicense = "Manual license";
        existing.Type = "planina";
        existing.Latitude = 44.1;
        existing.Longitude = 17.1;
        existing.Region = "Stara regija";
        existing.ManualOverrideFields =
        [
            nameof(Destination.Description), nameof(Destination.DescriptionSourceUrl),
            nameof(Destination.DescriptionLicense), nameof(Destination.DescriptionEn),
            nameof(Destination.DescriptionEnSourceUrl), nameof(Destination.DescriptionEnLicense), nameof(Destination.Type),
            nameof(Destination.Latitude), nameof(Destination.Longitude)
        ];
        var repository = new ImportRepository([existing]);
        var service = CreateService(repository, Data());

        await service.ImportAsync("Q444", default);

        Assert.Equal("Ručni opis", existing.Description);
        Assert.Equal("Manual description", existing.DescriptionEn);
        Assert.Equal("https://manual.test/bs", existing.DescriptionSourceUrl);
        Assert.Equal("https://manual.test/en", existing.DescriptionEnSourceUrl);
        Assert.Equal("Ručna licenca", existing.DescriptionLicense);
        Assert.Equal("Manual license", existing.DescriptionEnLicense);
        Assert.Equal("planina", existing.Type);
        Assert.Equal(44.1, existing.Latitude);
        Assert.Equal(17.1, existing.Longitude);
        Assert.Equal("Stara regija", existing.Region);
        Assert.Equal("manual", existing.Source);
    }

    [Fact]
    public async Task Import_enriches_only_missing_fields_of_a_linked_manual_destination()
    {
        var existing = ExistingDestination("Q901", "mostar");
        existing.Source = "manual";
        existing.ImportedAt = Now.AddDays(-30);
        existing.Name = "Ručni Mostar";
        existing.Type = "planina";
        existing.Region = "Ručna regija";
        existing.Latitude = 44.1;
        existing.Longitude = 17.1;
        existing.Description = "Ručni bosanski opis";
        existing.DescriptionEn = null;
        existing.ElevationM = null;
        existing.Population = null;
        existing.ImageUrl = null;
        existing.Tags = ["historija"];
        var repository = new ImportRepository([existing]);
        var service = CreateService(repository, Data(name: "Uvezeni naziv"));

        var result = await service.ImportAsync("Q901", default);

        Assert.True(result.IsSuccess);
        Assert.Equal("mostar", result.Slug);
        Assert.Single(repository.Items);
        Assert.Equal("manual", existing.Source);
        Assert.Equal("Ručni Mostar", existing.Name);
        Assert.Equal("planina", existing.Type);
        Assert.Equal("Ručna regija", existing.Region);
        Assert.Equal(44.1, existing.Latitude);
        Assert.Equal(17.1, existing.Longitude);
        Assert.Equal("Ručni bosanski opis", existing.Description);
        Assert.Equal("English sufficient description", existing.DescriptionEn);
        Assert.Equal(518, existing.ElevationM);
        Assert.Equal(275524, existing.Population);
        Assert.Equal("https://images.test/test.jpg", existing.ImageUrl);
        Assert.Equal(["historija"], existing.Tags);
    }

    [Fact]
    public async Task Refresh_fills_a_missing_region_but_keeps_a_manual_one()
    {
        var missing = ExistingDestination("Q910", "bez-regije");
        missing.ImportedAt = Now.AddDays(-30);
        missing.Region = string.Empty;
        var manual = ExistingDestination("Q911", "rucna-regija");
        manual.ImportedAt = Now.AddDays(-30);
        manual.Region = string.Empty;
        manual.ManualOverrideFields = [nameof(Destination.Region)];
        var repository = new ImportRepository([missing, manual]);
        var service = CreateService(repository, Data());

        await service.ImportAsync("Q910", default);
        await service.ImportAsync("Q911", default);

        Assert.Equal("Kanton test", missing.Region);
        Assert.Equal(string.Empty, manual.Region);
    }

    [Fact]
    public async Task Reimport_of_a_linked_manual_destination_keeps_one_record_and_its_slug()
    {
        var existing = ExistingDestination("Q902", "rucni-mostar");
        existing.Source = "manual";
        existing.ImportedAt = Now.AddDays(-30);
        var repository = new ImportRepository([existing]);
        var provider = new DestinationProvider(Data());
        var service = CreateService(repository, wikidata: provider);

        await service.ImportAsync("Q902", default);
        existing.ImportedAt = Now.AddDays(-30);
        var result = await service.ImportAsync("Q902", default);

        Assert.Equal("rucni-mostar", result.Slug);
        Assert.Single(repository.Items);
        Assert.Equal(2, provider.CallCount);
    }

    [Fact]
    public void Seed_wikidata_configuration_rejects_duplicate_qids()
    {
        var exception = Assert.Throws<InvalidOperationException>(() => SeedWikidataIds.Parse("""
            {
              "mostar": "Q123",
              "sarajevo": "q123"
            }
            """));

        Assert.Contains("Q123", exception.Message);
    }

    [Fact]
    public void Seed_wikidata_configuration_assigns_ids_without_changing_manual_source()
    {
        var destination = new Destination { Id = Guid.NewGuid(), Slug = "mostar", Source = "manual" };
        var mappings = SeedWikidataIds.Parse("""
            {
              "mostar": "Q456",
              "sarajevo": null
            }
            """);

        SeedWikidataIds.Apply(mappings, [destination]);

        Assert.Equal("Q456", destination.ExternalId);
        Assert.Equal("manual", destination.Source);
    }

    [Fact]
    public async Task Fresh_import_within_TTL_returns_without_provider_calls()
    {
        var existing = ExistingDestination("Q555", "postojeci");
        existing.ImportedAt = Now.AddHours(-1);
        var repository = new ImportRepository([existing]);
        var wikidata = new DestinationProvider(Data());
        var service = CreateService(repository, wikidata: wikidata);

        var result = await service.ImportAsync("Q555", default);

        Assert.Equal("postojeci", result.Slug);
        Assert.True(result.WasFresh);
        Assert.Equal(0, wikidata.CallCount);
    }

    [Fact]
    public async Task Import_at_the_TTL_boundary_refreshes_provider_data()
    {
        var existing = ExistingDestination("Q556", "istekao");
        existing.ImportedAt = Now.AddHours(-24);
        var repository = new ImportRepository([existing]);
        var wikidata = new DestinationProvider(Data());
        var service = CreateService(repository, wikidata: wikidata);

        var result = await service.ImportAsync("Q556", default);

        Assert.False(result.WasFresh);
        Assert.Equal(1, wikidata.CallCount);
    }

    [Fact]
    public async Task Import_stores_every_default_season_once_although_configuration_adds_to_the_built_in_list()
    {
        var repository = new ImportRepository();
        var service = new DestinationImportService(
            new DestinationProvider(Data()), new SummaryProvider(true), new ImageProvider(), repository, new FixedOverrides(),
            // What the configuration binder makes of a list that also has a default in code.
            new DestinationImportOptions { DefaultBestSeasons = ["spring", "summer", "autumn", "spring", "summer", "autumn"] },
            new FixedTimeProvider(Now));

        await service.ImportAsync("Q890", default);

        Assert.Equal(["spring", "summer", "autumn"], Assert.Single(repository.Items).BestSeasons);
    }

    [Fact]
    public async Task Import_succeeds_without_an_image_and_keeps_the_destination_usable()
    {
        var repository = new ImportRepository();
        var service = new DestinationImportService(
            new DestinationProvider(Data()), new SummaryProvider(true), new UnavailableImageProvider(), repository, new FixedOverrides(),
            new DestinationImportOptions { TtlHours = 24, DefaultBudgetTier = "standard", DefaultSuggestedStayMinDays = 1, DefaultSuggestedStayMaxDays = 3 },
            new FixedTimeProvider(Now));

        var result = await service.ImportAsync("Q888", default);

        Assert.True(result.IsSuccess);
        var destination = Assert.Single(repository.Items);
        Assert.Null(destination.ImageUrl);
        Assert.True(destination.IsRecommendationEligible);
    }

    [Fact]
    public async Task Import_succeeds_without_Wikipedia_and_excludes_the_destination_from_recommendations()
    {
        var repository = new ImportRepository();
        var service = new DestinationImportService(
            new DestinationProvider(Data()), new UnavailableSummaryProvider(), new ImageProvider(), repository, new FixedOverrides(),
            new DestinationImportOptions { TtlHours = 24, DefaultBudgetTier = "standard", DefaultSuggestedStayMinDays = 1, DefaultSuggestedStayMaxDays = 3 },
            new FixedTimeProvider(Now));

        var result = await service.ImportAsync("Q889", default);

        Assert.True(result.IsSuccess);
        var destination = Assert.Single(repository.Items);
        Assert.Empty(destination.Description);
        Assert.False(destination.IsRecommendationEligible);
        Assert.Equal("https://images.test/test.jpg", destination.ImageUrl);
    }

    [Fact]
    public async Task Insufficient_description_is_stored_but_excluded_from_recommendations()
    {
        var repository = new ImportRepository();
        var wikipedia = new SummaryProvider(false);
        var service = CreateService(repository, wikipedia: wikipedia);

        await service.ImportAsync("Q666", default);

        Assert.False(Assert.Single(repository.Items).IsRecommendationEligible);
    }

    [Fact]
    public async Task Concurrent_import_of_same_qid_fetches_and_inserts_once()
    {
        var repository = new ImportRepository();
        var wikidata = new DestinationProvider(Data(), TimeSpan.FromMilliseconds(40));
        var service = CreateService(repository, wikidata: wikidata);

        var results = await Task.WhenAll(
            service.ImportAsync("Q777", default),
            service.ImportAsync("Q777", default),
            service.ImportAsync("Q777", default));

        Assert.All(results, result => Assert.True(result.IsSuccess));
        Assert.Single(repository.Items);
        Assert.Equal(1, wikidata.CallCount);
    }

    private static DestinationImportService CreateService(
        ImportRepository repository,
        DestinationData? data = null,
        DestinationProvider? wikidata = null,
        SummaryProvider? wikipedia = null,
        IManualDestinationOverrides? overrides = null) => new(
            wikidata ?? new DestinationProvider(data ?? Data()),
            wikipedia ?? new SummaryProvider(true),
            new ImageProvider(),
            repository,
            overrides ?? new FixedOverrides(),
            new DestinationImportOptions
            {
                TtlHours = 24,
                DefaultBudgetTier = "standard",
                DefaultSuggestedStayMinDays = 1,
                DefaultSuggestedStayMaxDays = 3,
                DefaultBestTimeToVisit = "proljeće-jesen",
                DefaultBestSeasons = ["spring", "summer", "autumn"],
                TagsByType = new Dictionary<string, List<string>> { ["grad"] = ["grad", "kultura"] }
            },
            new FixedTimeProvider(Now));

    private static DestinationData Data(string name = "Test Grad") => new(
        "Q123", name, "Test City", 43.859, 18.429, "grad", 518, 275524, "Test.jpg",
        "Test_bs", "Test_en", "Kanton test");

    private static Destination ExistingDestination(string qid, string slug) => new()
    {
        Id = Guid.NewGuid(), ExternalId = qid, Slug = slug, Name = "Postojeći", Source = "wikidata",
        Region = "BiH", Description = "Opis", BestTimeToVisit = "ljeto", BudgetTier = "standard",
        SuggestedStayMinDays = 1, SuggestedStayMaxDays = 3, BestSeasons = ["summer"], Tags = ["grad"]
    };

    private sealed class DestinationProvider(DestinationData data, TimeSpan? delay = null) : IDestinationDataProvider
    {
        private int callCount;
        public int CallCount => callCount;
        public Task<DestinationDataSearchResult> SearchAsync(string searchText, CancellationToken cancellationToken) => throw new NotSupportedException();
        public async Task<DestinationDataResult> GetByQidAsync(string qid, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref callCount);
            if (delay is { } wait) await Task.Delay(wait, cancellationToken);
            return DestinationDataResult.Success(data with { Qid = qid });
        }
    }

    private sealed class SummaryProvider(bool sufficient) : IWikipediaSummaryProvider
    {
        public Task<WikipediaSummaryResult> GetSummariesAsync(string? bosnianArticle, string? englishArticle, CancellationToken cancellationToken) =>
            Task.FromResult(WikipediaSummaryResult.Success(
                new WikipediaSummary("Bosanski dovoljno dug opis", "https://bs.wikipedia.test/Test", "CC BY-SA", sufficient),
                new WikipediaSummary("English sufficient description", "https://en.wikipedia.test/Test", "CC BY-SA", true)));
    }

    private sealed class UnavailableSummaryProvider : IWikipediaSummaryProvider
    {
        public Task<WikipediaSummaryResult> GetSummariesAsync(string? bosnianArticle, string? englishArticle, CancellationToken cancellationToken) =>
            Task.FromResult(WikipediaSummaryResult.Failure("Wikipedia unavailable"));
    }

    private sealed class ImageProvider : IImageProvider
    {
        public Task<DestinationImageResult> GetImageAsync(string? imageName, CancellationToken cancellationToken) =>
            Task.FromResult(DestinationImageResult.Success(new DestinationImage(
                "https://images.test/test.jpg", "Autor", "CC BY-SA 4.0", "https://commons.test/Test")));
    }

    private sealed class UnavailableImageProvider : IImageProvider
    {
        public Task<DestinationImageResult> GetImageAsync(string? imageName, CancellationToken cancellationToken) =>
            Task.FromResult(DestinationImageResult.Failure("Image unavailable"));
    }

    private sealed class ImportRepository(IEnumerable<Destination>? seed = null) : IDestinationImportRepository
    {
        private readonly object mutex = new();
        public List<Destination> Items { get; } = seed?.ToList() ?? [];

        public Task<Destination?> GetByExternalIdAsync(string externalId, CancellationToken cancellationToken)
        {
            lock (mutex) return Task.FromResult(Items.SingleOrDefault(item => item.ExternalId == externalId));
        }

        public Task<bool> SlugExistsAsync(string slug, CancellationToken cancellationToken)
        {
            lock (mutex) return Task.FromResult(Items.Any(item => item.Slug == slug));
        }

        public Task<Destination> AddAsync(Destination destination, CancellationToken cancellationToken)
        {
            lock (mutex)
            {
                var existing = Items.SingleOrDefault(item => item.ExternalId == destination.ExternalId);
                if (existing is not null) return Task.FromResult(existing);
                Items.Add(destination);
                return Task.FromResult(destination);
            }
        }

        public Task SaveChangesAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }

    private sealed class FixedOverrides(params ManualDestinationOverride[] items) : IManualDestinationOverrides
    {
        public IReadOnlyCollection<ManualDestinationOverride> All => items;
        public ManualDestinationOverride? Find(string externalId) =>
            items.SingleOrDefault(item => item.ExternalId.Equals(externalId, StringComparison.OrdinalIgnoreCase));
    }

    private sealed class FixedTimeProvider(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }
}
