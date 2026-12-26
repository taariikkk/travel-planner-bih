using System.ComponentModel.DataAnnotations;
using System.Text.Json.Nodes;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

/// <summary>Accommodation lives in SeedData/accommodations/{slug}.json, one file per destination.</summary>
public sealed class CuratedAccommodationsTests
{
    private static readonly DateOnly Today = new(2026, 12, 26);

    [Fact]
    public void Parse_reads_every_field_of_a_full_record()
    {
        var record = Single(Full());

        Assert.Equal("mostar-hotel-most-001", record.Key);
        Assert.Equal("mostar", record.Destination);
        Assert.Equal("Hotel Most", record.Name);
        Assert.Equal(AccommodationType.Hotel, record.Type);
        Assert.Equal((43.34, 17.81), (record.Latitude, record.Longitude));
        Assert.Equal("Ulica 1, 88000 Mostar", record.Address);
        Assert.Equal(("Opis bs", "Opis en"), (record.DescriptionBs, record.DescriptionEn));
        Assert.Equal(new KmRange(80, 120.50m), record.PricePerNight);
        Assert.False(record.PriceIsApproximate);
        Assert.Equal(Today, record.PriceCheckedOn);
        Assert.Equal("https://example.com/prices", record.PriceSource);
        Assert.Equal("http://example.com/", record.ContactLink);
        Assert.Equal("+387 36 000 000", record.Phone);
        Assert.Equal("node/123", record.ExternalId);
        Assert.Equal(new CuratedImage("https://upload.wikimedia.org/a.jpg", "Autor", "CC BY-SA 4.0",
            "https://creativecommons.org/licenses/by-sa/4.0/", "https://commons.wikimedia.org/wiki/File:A.jpg", "Alt bs", "Alt en"), record.Image);
    }

    [Fact]
    public void A_record_without_the_optional_fields_has_an_approximate_price_and_no_photo()
    {
        var json = Full();
        foreach (var name in new[] { "priceApproximate", "phone", "externalId", "image" }) json.Remove(name);

        var record = Single(json);

        Assert.True(record.PriceIsApproximate);
        Assert.Null(record.Phone);
        Assert.Null(record.ExternalId);
        Assert.Null(record.Image);
    }

    [Fact]
    public void A_phone_is_enough_when_the_object_has_no_page()
    {
        var json = Full();
        json.Remove("contactLink");

        Assert.Null(Single(json).ContactLink);
    }

    [Fact]
    public void A_photo_we_were_allowed_to_host_is_a_path_on_our_own_site()
    {
        var json = Full();
        json["image"]!["url"] = "/accommodations/mostar/hotel-most.jpg";

        Assert.Equal("/accommodations/mostar/hotel-most.jpg", Single(json).Image!.Url);
    }

    // The price was read today in Sarajevo, where it can already be tomorrow by UTC.
    [Fact]
    public void A_price_may_be_checked_on_the_day_that_has_already_started_in_Sarajevo()
    {
        var json = Full();
        json["priceCheckedOn"] = "2026-12-27";

        Assert.Equal(new DateOnly(2026, 12, 27), Single(json).PriceCheckedOn);
    }

    /// <summary>The edit, and the field the message must name.</summary>
    public static TheoryData<string, string, string> InvalidValues => new()
    {
        { "name", "\"\"", "name" },
        { "name", "\" Hotel\"", "name" },
        { "type", "\"motel\"", "type" },
        { "destination", "\"sarajevo\"", "destination" },
        { "location", "{ \"latitude\": 17.81, \"longitude\": 43.34 }", "location" },
        { "location", "{ \"latitude\": \"43.34\", \"longitude\": 17.81 }", "latitude" },
        { "location", "{ \"latitude\": 43.34 }", "longitude" },
        { "location", "{ \"lat\": 43.34, \"lng\": 17.81 }", "lat" },
        { "location", "[43.34, 17.81]", "location" },
        { "address", "null", "address" },
        { "descriptionBs", "\"\"", "descriptionBs" },
        { "descriptionEn", "42", "descriptionEn" },
        { "pricePerNightKm", "90", "pricePerNightKm" },
        { "pricePerNightKm", "[90]", "pricePerNightKm" },
        { "pricePerNightKm", "[0, 90]", "pricePerNightKm" },
        { "pricePerNightKm", "[120, 90]", "pricePerNightKm" },
        { "pricePerNightKm", "[90, 10001]", "pricePerNightKm" },
        { "pricePerNightKm", "[90.555, 100]", "pricePerNightKm" },
        { "pricePerNightKm", "[\"90\", \"100\"]", "pricePerNightKm" },
        { "priceApproximate", "\"da\"", "priceApproximate" },
        { "priceCheckedOn", "\"26.12.2026\"", "priceCheckedOn" },
        { "priceCheckedOn", "\"2026-12-28\"", "priceCheckedOn" },
        { "priceSource", "\"http://example.com\"", "priceSource" },
        { "contactLink", "\"ftp://example.com\"", "contactLink" },
        { "contactLink", "\"www.example.com\"", "contactLink" },
        { "phone", "\"nema\"", "phone" },
        { "externalId", "\"123\"", "externalId" },
        { "externalId", "\"node/0\"", "externalId" },
        { "opis", "\"x\"", "opis" },
        { "image", "\"https://upload.wikimedia.org/a.jpg\"", "image" },
    };

    [Theory]
    [MemberData(nameof(InvalidValues))]
    public void An_invalid_value_names_the_file_the_object_and_the_field(string property, string value, string field)
    {
        var json = Full();
        json[property] = JsonNode.Parse(value);

        var error = Assert.Throws<ValidationException>(() => Single(json));

        Assert.StartsWith("accommodations/mostar.json: mostar-hotel-most-001: ", error.Message);
        Assert.Contains(field, error.Message["accommodations/mostar.json: mostar-hotel-most-001: ".Length..]);
    }

    [Theory]
    [InlineData("name")]
    [InlineData("type")]
    [InlineData("destination")]
    [InlineData("location")]
    [InlineData("address")]
    [InlineData("descriptionBs")]
    [InlineData("descriptionEn")]
    [InlineData("pricePerNightKm")]
    [InlineData("priceCheckedOn")]
    [InlineData("priceSource")]
    public void A_missing_field_is_named(string property)
    {
        var json = Full();
        json.Remove(property);

        var error = Assert.Throws<ValidationException>(() => Single(json));

        Assert.Equal($"accommodations/mostar.json: mostar-hotel-most-001: Nedostaje {property}.", error.Message);
    }

    [Fact]
    public void An_object_needs_a_link_or_a_phone()
    {
        var json = Full();
        json.Remove("contactLink");
        json.Remove("phone");

        var error = Assert.Throws<ValidationException>(() => Single(json));

        Assert.Contains("contactLink", error.Message);
        Assert.Contains("phone", error.Message);
    }

    [Theory]
    [InlineData("author", null)]
    [InlineData("license", null)]
    [InlineData("sourceUrl", null)]
    [InlineData("altBs", null)]
    [InlineData("altEn", null)]
    [InlineData("url", "http://upload.wikimedia.org/a.jpg")]
    [InlineData("url", "/accommodations/../secret.jpg")]
    [InlineData("url", "/pictures/a.jpg")]
    [InlineData("url", "/accommodations/a.svg")]
    [InlineData("credit", "Autor")]
    public void A_photo_without_its_full_credit_or_with_a_wrong_address_is_refused(string property, string? value)
    {
        var json = Full();
        if (value is null) json["image"]!.AsObject().Remove(property);
        else json["image"]![property] = value;

        var error = Assert.Throws<ValidationException>(() => Single(json));

        Assert.Contains(property, error.Message);
    }

    // Without a usable key the message counts the objects, as an editor would find them.
    [Theory]
    [InlineData(null)]
    [InlineData("\"Mostar Hotel\"")]
    [InlineData("\"hotel-most-001\"")]
    [InlineData("\"mostar-\"")]
    [InlineData("7")]
    public void An_unusable_key_is_reported_by_the_position_of_the_object(string? key)
    {
        var json = Full("mostar-drugi-002", "node/2");
        if (key is null) json.Remove("key");
        else json["key"] = JsonNode.Parse(key);

        var error = Assert.Throws<ValidationException>(() => Parse(("mostar.json", new JsonArray(Full(), json).ToJsonString())));

        Assert.StartsWith("accommodations/mostar.json: objekat br. 2: ", error.Message);
        Assert.Contains("key", error.Message);
    }

    [Fact]
    public void Keys_and_OSM_ids_are_unique_across_all_files()
    {
        var sameId = Full("jajce-hotel-001", "node/123");
        sameId["destination"] = "jajce";

        var twice = Assert.Throws<ValidationException>(() => Parse(("mostar.json", new JsonArray(Full(), Full(externalId: "node/2")).ToJsonString())));
        var elsewhere = Assert.Throws<ValidationException>(() =>
            Parse(("jajce.json", new JsonArray(sameId).ToJsonString()), ("mostar.json", new JsonArray(Full()).ToJsonString())));

        Assert.Contains("key", twice.Message);
        Assert.StartsWith("accommodations/mostar.json: mostar-hotel-most-001: ", elsewhere.Message);
        Assert.Contains("node/123", elsewhere.Message);
    }

    [Fact]
    public void A_field_written_twice_is_refused()
    {
        var json = Full().ToJsonString().Replace("\"name\":\"Hotel Most\"", "\"name\":\"Hotel Most\",\"name\":\"Hotel Drugi\"");

        var error = Assert.Throws<ValidationException>(() => Parse(("mostar.json", $"[{json}]")));

        Assert.Contains("name", error.Message);
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("[1]")]
    [InlineData("[{ \"key\": \"mostar-a\", }")]
    [InlineData("")]
    public void Broken_JSON_names_the_file(string json)
    {
        var error = Assert.Throws<ValidationException>(() => Parse(("mostar.json", json)));

        Assert.StartsWith("accommodations/mostar.json: ", error.Message);
    }

    [Fact]
    public void A_file_must_be_named_as_a_slug()
    {
        var error = Assert.Throws<ValidationException>(() => Parse(("Mostar.json", "[]")));

        Assert.StartsWith("accommodations/Mostar.json: ", error.Message);
    }

    [Fact]
    public void An_empty_file_is_allowed_so_a_destination_can_be_emptied()
    {
        Assert.Empty(Parse(("mostar.json", "[]")));
    }

    /// <summary>The files in the repository, so a mistake in a new town fails here and not when the API starts.</summary>
    [Fact]
    public void The_shipped_files_are_valid()
    {
        var folder = Path.Combine(AppContext.BaseDirectory, "SeedData", CuratedAccommodations.FolderName);

        var records = CuratedAccommodations.ParseFiles(CuratedAccommodations.ReadFiles(folder), DateOnly.FromDateTime(DateTime.UtcNow));

        Assert.Equal(30, records.Count(record => record.Destination == "sarajevo"));
        Assert.All(records.Where(record => record.Image is not null), record =>
        {
            // The page asks Commons for a standard width, which it can only build from the plain address of the original.
            if (record.Image!.Url.StartsWith("https://upload.wikimedia.org/", StringComparison.Ordinal))
            {
                Assert.Matches("^https://upload\\.wikimedia\\.org/wikipedia/commons/[0-9a-f]/[0-9a-f]{2}/[^/?#]+$", record.Image.Url);
                Assert.StartsWith("https://commons.wikimedia.org/wiki/File:", record.Image.SourceUrl);
            }
            Assert.NotEqual(record.Image.AltBs, record.Image.AltEn);
        });
    }

    private static IReadOnlyList<CuratedAccommodation> Parse(params (string Name, string Json)[] files) =>
        CuratedAccommodations.ParseFiles(files, Today);

    private static CuratedAccommodation Single(JsonObject json) =>
        Assert.Single(Parse(("mostar.json", new JsonArray(json).ToJsonString())));

    private static JsonObject Full(string key = "mostar-hotel-most-001", string externalId = "node/123")
    {
        var json = JsonNode.Parse("""
            {
              "key": "",
              "destination": "mostar",
              "name": "Hotel Most",
              "type": "hotel",
              "location": { "latitude": 43.34, "longitude": 17.81 },
              "address": "Ulica 1, 88000 Mostar",
              "descriptionBs": "Opis bs",
              "descriptionEn": "Opis en",
              "pricePerNightKm": [80, 120.50],
              "priceApproximate": false,
              "priceCheckedOn": "2026-12-26",
              "priceSource": "https://example.com/prices",
              "contactLink": "http://example.com/",
              "phone": "+387 36 000 000",
              "externalId": "",
              "image": {
                "url": "https://upload.wikimedia.org/a.jpg",
                "author": "Autor",
                "license": "CC BY-SA 4.0",
                "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
                "sourceUrl": "https://commons.wikimedia.org/wiki/File:A.jpg",
                "altBs": "Alt bs",
                "altEn": "Alt en"
              }
            }
            """)!.AsObject();
        json["key"] = key;
        json["externalId"] = externalId;
        return json;
    }
}
