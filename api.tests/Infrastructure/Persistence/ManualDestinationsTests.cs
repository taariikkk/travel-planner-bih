using System.ComponentModel.DataAnnotations;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

public sealed class ManualDestinationsTests
{
    [Fact]
    public void Parse_reads_overrides_and_finds_them_by_qid_in_any_case()
    {
        var overrides = ManualDestinations.Parse("""
            [
              { "externalId": "Q974745", "note": "Konjic je grad.", "fields": { "type": "grad", "tags": ["grad", "kultura"] } },
              { "externalId": "Q621027", "fields": { "isRecommendationEligible": false } }
            ]
            """);

        Assert.Equal(2, overrides.All.Count);
        var konjic = overrides.Find("q974745")!;
        Assert.Equal("grad", konjic.Type);
        Assert.Equal(["grad", "kultura"], konjic.Tags);
        Assert.Null(konjic.IsRecommendationEligible);
        Assert.False(overrides.Find("Q621027")!.IsRecommendationEligible);
        Assert.Null(overrides.Find("Q1"));
    }

    [Theory]
    [InlineData("""{ "externalId": "Q1", "fields": { "type": "grad" } }""")]
    [InlineData("""[ { "externalId": "konjic", "fields": { "type": "grad" } } ]""")]
    [InlineData("""[ { "externalId": "Q1", "fields": { "type": "grad" } }, { "externalId": "q1", "fields": { "type": "selo" } } ]""")]
    [InlineData("""[ { "externalId": "Q1", "fields": { "type": "stadion" } } ]""")]
    [InlineData("""[ { "externalId": "Q1", "fields": { "name": "Konjic" } } ]""")]
    [InlineData("""[ { "externalId": "Q1", "fields": { } } ]""")]
    [InlineData("""[ { "externalId": "Q1", "fields": { "tags": ["grad", ""] } } ]""")]
    [InlineData("""[ { "externalId": "Q1", "fields": { "isRecommendationEligible": "no" } } ]""")]
    [InlineData("""[ { "externalId": "Q1", "fields": { "isDestination": "no" } } ]""")]
    [InlineData("""[ { "externalId": "Q1", "fields": { "isDestination": false, "isRecommendationEligible": true } } ]""")]
    [InlineData("""[ { "externalId": "Q1", "slug": "konjic", "fields": { "type": "grad" } } ]""")]
    public void Parse_rejects_invalid_data(string json) =>
        Assert.Throws<ValidationException>(() => ManualDestinations.Parse(json));

    [Fact]
    public void Parse_reads_that_a_record_is_not_a_destination()
    {
        var overrides = ManualDestinations.Parse("""
            [ { "externalId": "Q957111", "note": "Regija Bijeljina je regija RS-a.", "fields": { "isDestination": false } } ]
            """);

        var regija = overrides.Find("Q957111")!;
        Assert.False(regija.IsDestination);
        Assert.Null(regija.Type);
        Assert.Null(regija.IsRecommendationEligible);
    }

    [Fact]
    public void Apply_of_not_a_destination_also_leaves_recommendations()
    {
        var overrides = ManualDestinations.Parse("""[ { "externalId": "Q957111", "fields": { "isDestination": false } } ]""");
        var regija = new Destination { Id = Guid.NewGuid(), ExternalId = "Q957111", Slug = "regija-bijeljina", Source = "wikidata" };

        ManualDestinations.Apply(overrides, [regija]);

        Assert.False(regija.IsDestination);
        Assert.False(regija.IsRecommendationEligible);
        Assert.Equal([nameof(Destination.IsDestination), nameof(Destination.IsRecommendationEligible)], regija.ManualOverrideFields);
    }

    [Fact]
    public void Apply_corrects_existing_records_and_skips_qids_that_are_not_imported_yet()
    {
        var overrides = ManualDestinations.Parse("""
            [
              { "externalId": "Q974745", "fields": { "type": "grad" } },
              { "externalId": "Q999999", "fields": { "isRecommendationEligible": false } }
            ]
            """);
        var konjic = new Destination { Id = Guid.NewGuid(), ExternalId = "Q974745", Slug = "konjic", Type = "ostalo", Source = "wikidata" };
        var other = new Destination { Id = Guid.NewGuid(), ExternalId = "Q1", Slug = "drugo", Type = "ostalo", Source = "wikidata" };

        var applied = ManualDestinations.Apply(overrides, [konjic, other]);

        Assert.Equal(1, applied);
        Assert.Equal("grad", konjic.Type);
        Assert.Equal([nameof(Destination.Type)], konjic.ManualOverrideFields);
        Assert.Equal("ostalo", other.Type);
        Assert.Empty(other.ManualOverrideFields);
    }

    [Fact]
    public void Shipped_manual_layer_corrects_the_known_wrong_imports()
    {
        var overrides = ManualDestinations.Parse(File.ReadAllText(
            Path.Combine(AppContext.BaseDirectory, "SeedData", "manual-destinations.json")));

        // Konjic (Q974745) is only a "human settlement" on Wikidata, so the import cannot tell it is a town.
        Assert.Equal("grad", overrides.Find("Q974745")!.Type);
        // Records imported before Wikidata:ExcludedClasses existed, and ones whose class no list names
        // (a dogfight, a college, a defunct diocese, a coin): the manual layer takes them out of search.
        // Q18277 is Kanton 10, which came up as a place to visit for nature.
        foreach (var qid in new[]
                 {
                     "Q621027", "Q1430945", "Q9333848", "Q9164955", "Q1270190", "Q55851203", "Q12756633",
                     "Q15622309", "Q957111", "Q782174", "Q13081337", "Q1984410", "Q27778098", "Q132030333", "Q18277"
                 })
            Assert.False(overrides.Find(qid)!.IsDestination, qid);
    }
}
