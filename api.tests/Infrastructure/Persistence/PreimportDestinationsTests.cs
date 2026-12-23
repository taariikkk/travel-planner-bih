using System.ComponentModel.DataAnnotations;
using TravelPlanner.Api.Infrastructure.Persistence;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

public sealed class PreimportDestinationsTests
{
    [Fact]
    public void Parse_returns_qids_in_file_order_upper_cased()
    {
        var qids = PreimportDestinations.Parse("""
            [
              { "externalId": "Q204434", "name": "Bihać" },
              { "externalId": "q37472", "name": "Kravica" }
            ]
            """);

        Assert.Equal(["Q204434", "Q37472"], qids);
    }

    [Theory]
    [InlineData("""{ "externalId": "Q1", "name": "Test" }""")]
    [InlineData("""[ { "externalId": "Bihac", "name": "Bihać" } ]""")]
    [InlineData("""[ { "externalId": "Q0", "name": "Nula" } ]""")]
    [InlineData("""[ { "externalId": "Q1", "name": "Prvi" }, { "externalId": "q1", "name": "Isti" } ]""")]
    [InlineData("""[ { "externalId": "Q1" } ]""")]
    [InlineData("""[ { "externalId": "Q1", "name": " " } ]""")]
    [InlineData("""[ { "externalId": "Q1", "name": "Test", "type": "grad" } ]""")]
    [InlineData("""[ "Q1" ]""")]
    public void Parse_rejects_invalid_data(string json) =>
        Assert.Throws<ValidationException>(() => PreimportDestinations.Parse(json));

    [Fact]
    public void Shipped_list_is_valid_and_leaves_out_curated_destinations()
    {
        var qids = PreimportDestinations.Load(Path.Combine(AppContext.BaseDirectory, "SeedData"));

        Assert.NotEmpty(qids);
        // Curated destinations already have their Q-ids through seed-wikidata-ids.json.
        var curated = SeedWikidataIds.Parse(File.ReadAllText(
            Path.Combine(AppContext.BaseDirectory, "SeedData", "seed-wikidata-ids.json"))).Values;
        Assert.Empty(qids.Intersect(curated, StringComparer.OrdinalIgnoreCase));
    }
}
