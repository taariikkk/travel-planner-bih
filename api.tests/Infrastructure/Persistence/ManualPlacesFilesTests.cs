using System.ComponentModel.DataAnnotations;
using TravelPlanner.Api.Infrastructure.Persistence;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

/// <summary>Manual places live in one file per destination (SeedData/manual-places/{slug}.json).</summary>
public sealed class ManualPlacesFilesTests
{
    [Fact]
    public void ParseFiles_merges_the_records_of_every_file()
    {
        var records = ManualPlacesSeeder.ParseFiles([
            ("mostar.json", Place("mostar-a", "mostar", "node/1")),
            ("sarajevo.json", Place("sarajevo-a", "sarajevo", "node/2"))
        ]);

        Assert.Equal(["mostar-a", "sarajevo-a"], records.Select(r => r.Key));
    }

    [Fact]
    public void ParseFiles_rejects_a_key_repeated_in_another_file_and_names_that_file()
    {
        var error = Assert.Throws<ValidationException>(() => ManualPlacesSeeder.ParseFiles([
            ("mostar.json", Place("isto", "mostar", "node/1")),
            ("sarajevo.json", Place("isto", "sarajevo", "node/2"))
        ]));

        Assert.Contains("sarajevo.json", error.Message);
    }

    [Fact]
    public void ParseFiles_rejects_an_osm_id_repeated_in_another_file()
    {
        var error = Assert.Throws<ValidationException>(() => ManualPlacesSeeder.ParseFiles([
            ("mostar.json", Place("mostar-a", "mostar", "way/7")),
            ("sarajevo.json", Place("sarajevo-a", "sarajevo", "way/7"))
        ]));

        Assert.Contains("sarajevo.json", error.Message);
    }

    [Fact]
    public void ParseFiles_rejects_a_record_that_does_not_belong_to_the_destination_of_its_file()
    {
        var error = Assert.Throws<ValidationException>(() => ManualPlacesSeeder.ParseFiles([
            ("mostar.json", Place("sarajevo-a", "sarajevo", "node/1"))
        ]));

        Assert.Contains("mostar.json", error.Message);
    }

    [Fact]
    public void ParseFiles_names_the_file_of_an_invalid_record()
    {
        var error = Assert.Throws<ValidationException>(() => ManualPlacesSeeder.ParseFiles([
            ("mostar.json", "[{\"key\":\"x\",\"destinations\":[\"mostar\"],\"fields\":{\"category\":\"bar\"}}]")
        ]));

        Assert.Contains("mostar.json", error.Message);
    }

    [Fact]
    public void Shipped_files_are_valid_and_one_per_destination()
    {
        var folder = Path.Combine(AppContext.BaseDirectory, "SeedData", ManualPlacesSeeder.FolderName);
        var files = ManualPlacesSeeder.ReadFiles(folder);

        var records = ManualPlacesSeeder.ParseFiles(files);

        Assert.Contains("mostar.json", files.Select(f => f.Name));
        Assert.Contains("sarajevo.json", files.Select(f => f.Name));
        Assert.Contains(records, r => r.Key == "mostar-stari-most-001" && r.ExternalId == "way/444333266");
        Assert.All(records.Where(r => r.Key.StartsWith("mostar-", StringComparison.Ordinal)),
            r => Assert.InRange(r.Fields["location"].GetProperty("latitude").GetDouble(), 43.2, 43.4));
    }

    private static string Place(string key, string destination, string externalId) =>
        $$$"""[{"key":"{{{key}}}","destinations":["{{{destination}}}"],"externalId":"{{{externalId}}}","fields":{"name":"{{{key}}}"}}]""";
}
