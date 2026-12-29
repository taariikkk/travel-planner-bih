using System.Net;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using TravelPlanner.Infrastructure.Providers;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Providers;

public sealed class WikidataProviderTests
{
    [Fact]
    public async Task Get_by_qid_maps_a_BiH_entity_from_fixture_data()
    {
        var provider = CreateProvider(new Dictionary<string, string>
        {
            ["wiki/Special:EntityData/Q111.json"] = Fixture("Q111.json"),
            ["wiki/Special:EntityData/Q300.json"] = Fixture("Q300.json")
        });

        var result = await provider.GetByQidAsync("Q111", default);

        Assert.True(result.IsSuccess);
        var destination = Assert.IsType<TravelPlanner.Application.DTOs.DestinationData>(result.Data);
        Assert.Equal("Test Grad", destination.NameBs);
        Assert.Equal("Test City", destination.NameEn);
        Assert.Equal(43.859, destination.Latitude);
        Assert.Equal(18.429, destination.Longitude);
        Assert.Equal("grad", destination.Type);
        Assert.Equal(518, destination.ElevationM);
        Assert.Equal(275524, destination.Population);
        Assert.Equal("Sarajevo.jpg", destination.ImageName);
        Assert.Equal("Test Grad", destination.BosnianWikipediaArticle);
        Assert.Equal("Test City", destination.EnglishWikipediaArticle);
        // The fixture's label for Q300 is "Kanton test": the name comes from configuration instead.
        Assert.Equal("Federacija BiH", destination.Region);
    }

    [Fact]
    public async Task Region_is_found_in_any_P131_value_not_only_the_first()
    {
        // Real case: "Grad Bijeljina" lists "Regija Bijeljina" (a dead end) before Republika Srpska.
        var handler = new FixtureHandler(new Dictionary<string, string>
        {
            ["wiki/Special:EntityData/Q500.json"] = Entity("Q500", "Test Grad", "\"P17\": [" + Claim("Q225") + "], \"P131\": [" + Claim("Q510") + "]"),
            ["wiki/Special:EntityData/Q510.json"] = Entity("Q510", "Grad Test", "\"P131\": [" + Claim("Q520") + ", " + Claim("Q300") + "]")
        });

        var result = await CreateProvider(handler).GetByQidAsync("Q500", default);

        Assert.True(result.IsSuccess);
        Assert.Equal("Federacija BiH", result.Data!.Region);
        // The region's name comes from configuration, so neither the region nor the dead end is fetched.
        Assert.DoesNotContain(handler.RequestPaths, path => path.Contains("Q300", StringComparison.Ordinal) || path.Contains("Q520", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Entity_whose_classes_are_all_unmapped_or_excluded_is_not_a_destination()
    {
        // Real case: Gradski stadion Banja Luka (Q621027) is only "stadium" (Q483110).
        var provider = CreateProvider(new Dictionary<string, string>
        {
            ["wiki/Special:EntityData/Q600.json"] = Entity("Q600", "Gradski stadion", "\"P17\": [" + Claim("Q225") + "], \"P31\": [" + Claim("Q483110") + "]")
        });

        var result = await provider.GetByQidAsync("Q600", default);

        Assert.True(result.IsSuccess);
        Assert.False(result.Data!.IsDestination);
        Assert.Equal("ostalo", result.Data.Type);
    }

    [Fact]
    public async Task Mapped_class_wins_over_an_excluded_class()
    {
        // Real case: Banja Luka is both "municipality of the Republika Srpska" and "city" (Q515).
        var provider = CreateProvider(new Dictionary<string, string>
        {
            ["wiki/Special:EntityData/Q610.json"] = Entity("Q610", "Test Grad", "\"P17\": [" + Claim("Q225") + "], \"P31\": [" + Claim("Q57315116") + ", " + Claim("Q515") + "]")
        });

        var result = await provider.GetByQidAsync("Q610", default);

        Assert.True(result.Data!.IsDestination);
        Assert.Equal("grad", result.Data.Type);
    }

    [Fact]
    public async Task Unmapped_class_that_is_not_excluded_stays_a_destination_of_type_ostalo()
    {
        // A waterfall or a national park has no mapped type yet, but is still a place to visit.
        var provider = CreateProvider(new Dictionary<string, string>
        {
            ["wiki/Special:EntityData/Q620.json"] = Entity("Q620", "Test vodopad", "\"P17\": [" + Claim("Q225") + "], \"P31\": [" + Claim("Q34038") + "]")
        });

        var result = await provider.GetByQidAsync("Q620", default);

        Assert.True(result.Data!.IsDestination);
        Assert.Equal("ostalo", result.Data.Type);
    }

    // P31 lists as Wikidata has them (checked on wikidata.org, December 2026), against the shipped configuration.
    [Theory]
    [InlineData("Gradski stadion Banja Luka", "Q483110", false, "ostalo")]
    [InlineData("Međunarodni aerodrom Banja Luka", "Q644371 Q1248784 Q94993988", false, "ostalo")]
    [InlineData("Glavna željeznička stanica u Sarajevu", "Q55488", false, "ostalo")]
    [InlineData("Općina Centar", "Q17268368 Q15284", false, "ostalo")]
    [InlineData("Konjičko drvorezbarstvo", "Q337907 Q2207288 Q877729 Q2424752", false, "ostalo")]
    [InlineData("Konjic", "Q486972", true, "ostalo")]
    [InlineData("Grad Konjic", "Q102104752 Q12357920 Q17268368", false, "ostalo")]
    [InlineData("Grad Bijeljina", "Q57315116 Q102104752 Q12357832", false, "ostalo")]
    [InlineData("Regija Bijeljina", "Q3931963", false, "ostalo")]
    [InlineData("Regija Banja Luka", "Q3931963", false, "ostalo")]
    [InlineData("Kanton 10", "Q18279", false, "ostalo")]
    [InlineData("Bijeljina", "Q2706302 Q515 Q1549591", true, "grad")]
    [InlineData("Neum", "Q3257686 Q16085106 Q902814", true, "grad")]
    [InlineData("Travnik", "Q3257686 Q16085106", true, "grad")]
    [InlineData("Mostar", "Q3957", true, "grad")]
    [InlineData("Banja Luka", "Q57315116 Q515 Q1549591", true, "grad")]
    [InlineData("Jahorina", "Q46831", true, "planina")]
    public async Task Shipped_configuration_classifies_real_entities(string name, string classes, bool isDestination, string type)
    {
        var claims = string.Join(", ", classes.Split(' ').Select(Claim));
        var handler = new FixtureHandler(new Dictionary<string, string>
        {
            ["wiki/Special:EntityData/Q700.json"] = Entity("Q700", name, "\"P17\": [" + Claim("Q225") + "], \"P31\": [" + claims + "]")
        });
        var configuration = new ConfigurationBuilder()
            .AddJsonFile(Path.Combine(AppContext.BaseDirectory, "appsettings.json"))
            .Build();
        var options = configuration.GetSection(WikidataOptions.SectionName).Get<WikidataOptions>()!;
        var provider = new WikidataProvider(new FixtureHttpClientFactory(new HttpClient(handler) { BaseAddress = new Uri("https://www.wikidata.org/") }),
            Options.Create(options), new WikidataSearchCache());

        var result = await provider.GetByQidAsync("Q700", default);

        Assert.Equal(isDestination, result.Data!.IsDestination);
        Assert.Equal(type, result.Data.Type);
    }

    [Fact]
    public async Task Search_leaves_out_entities_that_are_not_destinations()
    {
        var provider = CreateProvider(new Dictionary<string, string>
        {
            ["w/api.php?action=wbsearchentities&format=json&language=bs&limit=10&search=Banja"] =
                """{ "search": [ { "id": "Q600" }, { "id": "Q610" } ] }""",
            ["wiki/Special:EntityData/Q600.json"] = Entity("Q600", "Gradski stadion", "\"P17\": [" + Claim("Q225") + "], \"P31\": [" + Claim("Q483110") + "]"),
            ["wiki/Special:EntityData/Q610.json"] = Entity("Q610", "Test Grad", "\"P17\": [" + Claim("Q225") + "], \"P31\": [" + Claim("Q515") + "]")
        });

        var result = await provider.SearchAsync("Banja", default);

        Assert.True(result.IsSuccess);
        Assert.Equal("Q610", Assert.Single(result.Destinations).Qid);
    }

    [Fact]
    public async Task Search_uses_english_only_when_bosnian_returns_no_BiH_results()
    {
        var handler = new FixtureHandler(new Dictionary<string, string>
        {
            ["w/api.php?action=wbsearchentities&format=json&language=bs&limit=10&search=Sarajevo"] = Fixture("search-empty.json"),
            ["w/api.php?action=wbsearchentities&format=json&language=en&limit=10&search=Sarajevo"] = Fixture("search-bs.json"),
            ["wiki/Special:EntityData/Q111.json"] = Fixture("Q111.json"),
            ["wiki/Special:EntityData/Q300.json"] = Fixture("Q300.json")
        });
        var provider = CreateProvider(handler);

        var result = await provider.SearchAsync("Sarajevo", default);

        Assert.True(result.IsSuccess);
        Assert.Single(result.Destinations);
        Assert.Contains(handler.RequestPaths, path => path.Contains("language=bs", StringComparison.Ordinal));
        Assert.Contains(handler.RequestPaths, path => path.Contains("language=en", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Repeated_search_is_answered_from_the_cache()
    {
        var handler = new FixtureHandler(new Dictionary<string, string>
        {
            ["w/api.php?action=wbsearchentities&format=json&language=bs&limit=10&search=Sarajevo"] = Fixture("search-bs.json"),
            ["wiki/Special:EntityData/Q111.json"] = Fixture("Q111.json"),
            ["wiki/Special:EntityData/Q300.json"] = Fixture("Q300.json")
        });
        var cache = new WikidataSearchCache();
        var first = await CreateProvider(handler, cache).SearchAsync("Sarajevo", default);
        var requestsAfterFirst = handler.RequestPaths.Count;

        // A new provider (one per request scope) shares the singleton cache; case and spaces do not matter.
        var second = await CreateProvider(handler, cache).SearchAsync("  sarajevo ", default);

        Assert.True(first.IsSuccess);
        Assert.True(second.IsSuccess);
        Assert.Single(second.Destinations);
        Assert.Equal(requestsAfterFirst, handler.RequestPaths.Count);
    }

    [Fact]
    public async Task Failed_search_is_not_cached()
    {
        var handler = new FixtureHandler(new Dictionary<string, string>());
        var cache = new WikidataSearchCache();

        var first = await CreateProvider(handler, cache).SearchAsync("Mostar", default);
        var requestsAfterFirst = handler.RequestPaths.Count;
        await CreateProvider(handler, cache).SearchAsync("Mostar", default);

        Assert.False(first.IsSuccess);
        Assert.True(handler.RequestPaths.Count > requestsAfterFirst);
    }

    [Fact]
    public async Task Non_BiH_entities_and_invalid_qids_return_failures_without_throwing()
    {
        var provider = CreateProvider(new Dictionary<string, string>
        {
            ["wiki/Special:EntityData/Q999.json"] = Fixture("Q999.json")
        });

        var invalid = await provider.GetByQidAsync("sarajevo", default);
        var foreign = await provider.GetByQidAsync("Q999", default);

        Assert.False(invalid.IsSuccess);
        Assert.False(foreign.IsSuccess);
        Assert.Null(foreign.Data);
    }

    [Fact]
    public async Task Http_failures_return_unsuccessful_results()
    {
        var provider = CreateProvider(new FixtureHandler(new Dictionary<string, string>()));

        var result = await provider.GetByQidAsync("Q111", default);

        Assert.False(result.IsSuccess);
        Assert.NotNull(result.Error);
    }

    private static WikidataProvider CreateProvider(IReadOnlyDictionary<string, string> responses) => CreateProvider(new FixtureHandler(responses));

    private static WikidataProvider CreateProvider(FixtureHandler handler, WikidataSearchCache? cache = null)
    {
        var client = new HttpClient(handler) { BaseAddress = new Uri("https://www.wikidata.org/"), Timeout = TimeSpan.FromSeconds(1) };
        var factory = new FixtureHttpClientFactory(client);
        var options = Options.Create(new WikidataOptions
        {
            ClassTypeMappings = new Dictionary<string, string> { ["Q515"] = "grad" },
            ExcludedClasses = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                ["Q483110"] = "stadium", ["Q57315116"] = "municipality of the Republika Srpska"
            },
            Regions = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) { ["Q300"] = "Federacija BiH" }
        });
        return new WikidataProvider(factory, options, cache ?? new WikidataSearchCache());
    }

    private static string Claim(string qid) => $$"""{ "mainsnak": { "datavalue": { "value": { "id": "{{qid}}" } } } }""";

    private static string Entity(string qid, string label, string claims) =>
        $$"""{ "entities": { "{{qid}}": { "labels": { "bs": { "value": "{{label}}" } }, "claims": { {{claims}} } } } }""";

    private static string Fixture(string name) => File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Fixtures", "Wikidata", name));

    private sealed class FixtureHttpClientFactory(HttpClient client) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => client;
    }

    private sealed class FixtureHandler(IReadOnlyDictionary<string, string> responses) : HttpMessageHandler
    {
        public List<string> RequestPaths { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var path = request.RequestUri!.PathAndQuery.TrimStart('/');
            RequestPaths.Add(path);
            return Task.FromResult(responses.TryGetValue(path, out var response)
                ? new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(response) }
                : new HttpResponseMessage(HttpStatusCode.InternalServerError));
        }
    }
}
