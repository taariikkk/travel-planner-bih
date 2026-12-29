using System.ComponentModel.DataAnnotations;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

/// <summary>Curated destinations live in SeedData/curated-destinations/{slug}.json, one file per destination.</summary>
public sealed class CuratedDestinationsTests
{
    [Fact]
    public void Parse_reads_every_field_of_a_full_record()
    {
        var record = Single(Full());

        Assert.Equal("mostar", record.Slug);
        Assert.Equal("Mostar", record.Name);
        Assert.Equal("grad", record.Type);
        Assert.Equal("Federacija BiH", record.Region);
        Assert.Equal(43.3373, record.Latitude);
        Assert.Equal(17.815, record.Longitude);
        Assert.Equal([4, 5, 9, 10], record.BestMonths);
        Assert.Equal(["historija", "grad"], record.Tags);
        Assert.Equal((1, 2, 2), (record.MinDays, record.MaxDays, record.RecommendedDays));
        Assert.Equal("standard", record.BudgetTier);
        Assert.Equal(new KmRange(35, 55), record.DailyBudget!.MealsAndDrinks);
        Assert.Equal(new KmRange(10, 25), record.DailyBudget.Admissions);
        Assert.Equal(new KmRange(45, 80), record.DailyBudget.Total);
        Assert.Equal(["accommodation", "transport"], record.DailyBudget.Excludes);
        Assert.Equal("Kenneth Sonntag", record.Image!.Author);
        Assert.Equal("https://unsplash.com/license", record.Image.LicenseUrl);
        Assert.Equal("Alt bs", record.Image.AltBs);
    }

    [Theory]
    [InlineData(new[] { 4, 5, 9, 10 }, new[] { "spring", "autumn" })]
    [InlineData(new[] { 6, 7, 8, 9 }, new[] { "summer" })]
    [InlineData(new[] { 12, 1, 2, 3, 6, 7, 8, 9 }, new[] { "summer", "winter" })]
    [InlineData(new[] { 4, 5, 6, 7, 8, 9, 10 }, new[] { "spring", "summer", "autumn" })]
    public void Best_seasons_follow_the_best_months_when_two_of_a_seasons_three_months_are_best(int[] months, string[] seasons)
    {
        var json = Full();
        json["bestMonths"] = new JsonArray(months.Select(month => (JsonNode)month).ToArray());

        Assert.Equal(seasons, Single(json).BestSeasons);
    }

    [Fact]
    public void Explicit_best_seasons_and_best_time_text_are_kept_when_there_are_no_best_months()
    {
        var json = Full();
        json.Remove("bestMonths");
        json["bestSeasons"] = new JsonArray("winter", "summer");
        json["bestTimeToVisitBs"] = "decembar-mart";
        json["bestTimeToVisitEn"] = "December-March";

        var record = Single(json);

        Assert.Empty(record.BestMonths);
        Assert.Equal(["winter", "summer"], record.BestSeasons);
        Assert.Equal(("decembar-mart", "December-March"), (record.BestTimeToVisitBs, record.BestTimeToVisitEn));
    }

    [Theory]
    [InlineData("slug", "Mostar")]
    [InlineData("type", "stadion")]
    [InlineData("region", "Hercegovina")]
    [InlineData("descriptionBs", "")]
    [InlineData("unknown", "x")]
    public void Parse_rejects_an_invalid_value(string property, string value)
    {
        var json = Full();
        json[property] = value;

        Assert.Throws<ValidationException>(() => Single(json));
    }

    public static TheoryData<string> InvalidEdits => new()
    {
        "location outside BiH", "month 13", "repeated month", "months and seasons", "neither months nor seasons",
        "only one best time text", "min above max", "recommended outside range", "unknown budget level",
        "range min above max", "total below its parts", "unknown exclusion", "image without alt",
        "image over http", "no tags"
    };

    [Theory]
    [MemberData(nameof(InvalidEdits))]
    public void Parse_rejects_an_inconsistent_record(string edit)
    {
        var json = Full();
        switch (edit)
        {
            case "location outside BiH": json["location"]!["latitude"] = 48.2; break;
            case "month 13": json["bestMonths"] = new JsonArray(4, 13); break;
            case "repeated month": json["bestMonths"] = new JsonArray(4, 4); break;
            case "months and seasons": json["bestSeasons"] = new JsonArray("spring"); break;
            case "neither months nor seasons": json.Remove("bestMonths"); break;
            case "only one best time text": json["bestTimeToVisitBs"] = "april-maj"; break;
            case "min above max": json["typicalStayDays"]!["min"] = 3; break;
            case "recommended outside range": json["typicalStayDays"]!["recommended"] = 5; break;
            case "unknown budget level": json["budget"]!["level"] = "luxury"; break;
            case "range min above max": json["budget"]!["perPersonPerDayKm"]!["admissions"] = new JsonArray(30, 25); break;
            case "total below its parts": json["budget"]!["perPersonPerDayKm"]!["total"] = new JsonArray(40, 80); break;
            case "unknown exclusion": json["budget"]!["excludes"] = new JsonArray("smještaj"); break;
            case "image without alt": json["image"]!.AsObject().Remove("altEn"); break;
            case "image over http": json["image"]!["url"] = "http://images.unsplash.com/photo-1"; break;
            case "no tags": json["tags"] = new JsonArray(); break;
        }

        Assert.Throws<ValidationException>(() => Single(json));
    }

    [Fact]
    public void ParseFiles_requires_the_file_to_be_named_by_the_slug()
    {
        var error = Assert.Throws<ValidationException>(() =>
            CuratedDestinations.ParseFiles([("sarajevo.json", Full().ToJsonString())]));

        Assert.Contains("sarajevo.json", error.Message);
    }

    [Fact]
    public void ApplyTo_writes_the_record_marks_its_fields_manual_and_upserts_both_translations()
    {
        var destination = new Destination
        {
            Id = Guid.NewGuid(), Slug = "mostar", Source = "manual",
            DescriptionSourceUrl = "https://bs.wikipedia.org/wiki/Mostar", DescriptionLicense = "CC BY-SA 4.0",
            ManualOverrideFields = [nameof(Destination.Population)],
            Translations = [new DestinationTranslation { Id = Guid.NewGuid(), LanguageCode = "bs", Description = "Staro." }]
        };

        Single(Full()).ApplyTo(destination);

        Assert.Equal("manual", destination.Source);
        Assert.Equal("Opis bs", destination.Description);
        Assert.Equal("bs", destination.DescriptionLanguage);
        Assert.Equal("Opis en", destination.DescriptionEn);
        Assert.Null(destination.DescriptionSourceUrl);
        Assert.Null(destination.DescriptionLicense);
        Assert.Equal(string.Empty, destination.BestTimeToVisit);
        Assert.Equal([4, 5, 9, 10], destination.BestMonths);
        Assert.Equal(["spring", "autumn"], destination.BestSeasons);
        Assert.Equal((1, 2, 2), (destination.SuggestedStayMinDays, destination.SuggestedStayMaxDays, destination.SuggestedStayRecommendedDays));
        Assert.Equal((35m, 55m, 10m, 25m, 45m, 80m), (destination.DailyMealsMinKm, destination.DailyMealsMaxKm,
            destination.DailyAdmissionsMinKm, destination.DailyAdmissionsMaxKm, destination.DailyBudgetMinKm, destination.DailyBudgetMaxKm));
        Assert.Equal(["accommodation", "transport"], destination.DailyBudgetExcludes);
        Assert.Equal("https://unsplash.com/license", destination.ImageLicenseUrl);
        Assert.Contains(nameof(Destination.Population), destination.ManualOverrideFields);
        Assert.Contains(nameof(Destination.Description), destination.ManualOverrideFields);
        Assert.Contains(nameof(Destination.DescriptionEn), destination.ManualOverrideFields);
        Assert.Contains(nameof(Destination.ImageUrl), destination.ManualOverrideFields);
        Assert.Contains(nameof(Destination.BestSeasons), destination.ManualOverrideFields);
        Assert.Equal(destination.ManualOverrideFields.Count, destination.ManualOverrideFields.Distinct().Count());

        var bs = Assert.Single(destination.Translations, translation => translation.LanguageCode == "bs");
        var en = Assert.Single(destination.Translations, translation => translation.LanguageCode == "en");
        Assert.Equal(("Opis bs", "Alt bs"), (bs.Description, bs.ImageAlt));
        Assert.Equal(("Opis en", "Alt en", string.Empty), (en.Description, en.ImageAlt, en.BestTimeToVisit));
    }

    [Fact]
    public void ApplyTo_is_idempotent()
    {
        var destination = new Destination { Id = Guid.NewGuid(), Slug = "mostar" };
        var record = Single(Full());

        record.ApplyTo(destination);
        var fields = destination.ManualOverrideFields.ToList();
        record.ApplyTo(destination);

        Assert.Equal(fields, destination.ManualOverrideFields);
        Assert.Equal(2, destination.Translations.Count);
    }

    [Fact]
    public void ApplyTo_leaves_the_photo_to_the_import_when_the_record_has_none()
    {
        var json = Full();
        json.Remove("image");
        var destination = new Destination { Id = Guid.NewGuid(), Slug = "mostar", ImageUrl = "https://upload.wikimedia.org/a.jpg" };

        Single(json).ApplyTo(destination);

        Assert.Equal("https://upload.wikimedia.org/a.jpg", destination.ImageUrl);
        Assert.DoesNotContain(nameof(Destination.ImageUrl), destination.ManualOverrideFields);
    }

    [Fact]
    public void Shipped_files_hold_every_curated_destination_and_the_new_Mostar()
    {
        var folder = Path.Combine(AppContext.BaseDirectory, "SeedData", CuratedDestinations.FolderName);

        var records = CuratedDestinations.ParseFiles(CuratedDestinations.ReadFiles(folder));

        Assert.Equal(["banja-luka", "bjelasnica", "jahorina", "jajce", "mostar", "neum", "pocitelj", "sarajevo", "travnik", "trebinje", "visegrad"],
            records.Select(record => record.Slug));
        var mostar = records.Single(record => record.Slug == "mostar");
        Assert.Equal([4, 5, 9, 10], mostar.BestMonths);
        Assert.Equal(new KmRange(45, 80), mostar.DailyBudget!.Total);
        Assert.StartsWith("https://images.unsplash.com/", mostar.Image!.Url);
        // Neum is a town on the coast (Wikidata P31 "border city"); the sea is in its tags, not its type.
        var neum = records.Single(record => record.Slug == "neum");
        Assert.Equal("grad", neum.Type);
        Assert.Equal([6, 7, 8, 9], neum.BestMonths);
        Assert.Equal(["summer"], neum.BestSeasons);
        Assert.All(records.Where(record => record.BestMonths.Count == 0), record => Assert.NotNull(record.BestTimeToVisitEn));
    }

    [Fact]
    public void Shipped_files_give_a_free_photo_to_every_destination_the_import_has_none_for()
    {
        var folder = Path.Combine(AppContext.BaseDirectory, "SeedData", CuratedDestinations.FolderName);
        var records = CuratedDestinations.ParseFiles(CuratedDestinations.ReadFiles(folder));

        // The photos of these three come from Commons with the import.
        Assert.Equal(["banja-luka", "jajce", "sarajevo"], records.Where(record => record.Image is null).Select(record => record.Slug));
        Assert.All(records.Where(record => record.Image is not null), record =>
        {
            var image = record.Image!;
            Assert.NotNull(image.LicenseUrl);
            Assert.True(image.Url.StartsWith("https://images.unsplash.com/photo-", StringComparison.Ordinal)
                ? image.License == "Unsplash License" && image.SourceUrl.StartsWith("https://unsplash.com/photos/", StringComparison.Ordinal)
                : image.Url.StartsWith("https://upload.wikimedia.org/", StringComparison.Ordinal)
                    && image.SourceUrl.StartsWith("https://commons.wikimedia.org/wiki/File:", StringComparison.Ordinal), record.Slug);
        });
    }

    [Fact]
    public void Shipped_photos_say_where_their_best_part_is_when_that_is_not_the_middle()
    {
        var folder = Path.Combine(AppContext.BaseDirectory, "SeedData", CuratedDestinations.FolderName);
        var urls = CuratedDestinations.ParseFiles(CuratedDestinations.ReadFiles(folder))
            .Where(record => record.Image is not null).ToDictionary(record => record.Slug, record => new Uri(record.Image!.Url));

        // A strip of a photo shows only a third of its height: the bridge, or the minaret and not the sky above it. The web reads
        // this fragment (photoFocus in commons-image.ts).
        Assert.Equal(["mostar", "pocitelj", "visegrad"], urls.Where(pair => pair.Value.Fragment.Length > 0).Select(pair => pair.Key).Order());
        Assert.All(urls.Values.Where(url => url.Fragment.Length > 0), url =>
        {
            var part = Regex.Match(url.Fragment, "^#xywh=percent:0,([0-9]{1,2}),100,([0-9]{1,2})$");
            Assert.True(part.Success, url.Fragment);
            Assert.InRange(int.Parse(part.Groups[1].Value) + int.Parse(part.Groups[2].Value), 1, 100);
        });
    }

    private static CuratedDestination Single(JsonObject json) =>
        Assert.Single(CuratedDestinations.ParseFiles([($"{json["slug"]}.json", json.ToJsonString())]));

    private static JsonObject Full() => JsonNode.Parse("""
        {
          "slug": "mostar",
          "name": "Mostar",
          "type": "grad",
          "region": "Federacija BiH",
          "location": { "latitude": 43.3373, "longitude": 17.815 },
          "descriptionBs": "Opis bs",
          "descriptionEn": "Opis en",
          "bestMonths": [4, 5, 9, 10],
          "tags": ["historija", "grad"],
          "typicalStayDays": { "min": 1, "max": 2, "recommended": 2 },
          "budget": {
            "level": "standard",
            "perPersonPerDayKm": { "mealsAndDrinks": [35, 55], "admissions": [10, 25], "total": [45, 80] },
            "excludes": ["accommodation", "transport"]
          },
          "image": {
            "url": "https://images.unsplash.com/photo-1?w=2560",
            "author": "Kenneth Sonntag",
            "license": "Unsplash License",
            "licenseUrl": "https://unsplash.com/license",
            "sourceUrl": "https://unsplash.com/photos/XVv47YyUBXM",
            "altBs": "Alt bs",
            "altEn": "Alt en"
          }
        }
        """)!.AsObject();
}
