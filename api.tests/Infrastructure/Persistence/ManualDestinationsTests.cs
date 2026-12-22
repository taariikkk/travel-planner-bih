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
    [InlineData("""[ { "externalId": "Q1", "slug": "konjic", "fields": { "type": "grad" } } ]""")]
    public void Parse_rejects_invalid_data(string json) =>
        Assert.Throws<ValidationException>(() => ManualDestinations.Parse(json));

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
        // Records imported before Wikidata:ExcludedClasses existed: refreshes only fill gaps, so they stay listed.
        foreach (var qid in new[] { "Q621027", "Q1430945", "Q9333848", "Q1270190", "Q55851203" })
            Assert.False(overrides.Find(qid)!.IsRecommendationEligible);
    }
}
