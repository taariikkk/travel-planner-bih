using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using NetTopologySuite.Geometries;
using TravelPlanner.Api.Domain.Entities;
using static TravelPlanner.Api.Infrastructure.Persistence.SeedJson;

namespace TravelPlanner.Api.Infrastructure.Persistence;

/// <summary>One object from SeedData/accommodations/{slug}.json. The price is for two people in one room, for one night.</summary>
public sealed record CuratedAccommodation(
    string Key,
    string Destination,
    string Name,
    AccommodationType Type,
    double Latitude,
    double Longitude,
    string Address,
    string DescriptionBs,
    string DescriptionEn,
    KmRange PricePerNight,
    bool PriceIsApproximate,
    DateOnly PriceCheckedOn,
    string PriceSource,
    string? ContactLink,
    string? Phone,
    string? ExternalId,
    CuratedImage? Image)
{
    /// <summary>Writes every field, so whatever was taken out of the file (a photo, a phone) leaves the row too.</summary>
    public void ApplyTo(Accommodation accommodation, Guid destinationId)
    {
        accommodation.DestinationId = destinationId;
        accommodation.ManualKey = Key;
        accommodation.IsActive = true;
        accommodation.Source = "manual";
        accommodation.ExternalId = ExternalId;
        accommodation.Name = Name;
        accommodation.Type = Type;
        accommodation.Location = new Point(Longitude, Latitude) { SRID = 4326 };
        accommodation.Address = Address;
        accommodation.DescriptionBs = DescriptionBs;
        accommodation.DescriptionEn = DescriptionEn;
        accommodation.PriceMinKM = PricePerNight.Min;
        accommodation.PriceMaxKM = PricePerNight.Max;
        accommodation.PriceIsApproximate = PriceIsApproximate;
        accommodation.PriceCheckedOn = PriceCheckedOn;
        accommodation.PriceSourceUrl = PriceSource;
        accommodation.ContactLink = ContactLink;
        accommodation.Phone = Phone;
        accommodation.ImageUrl = Image?.Url;
        accommodation.ImageAuthor = Image?.Author;
        accommodation.ImageLicense = Image?.License;
        accommodation.ImageLicenseUrl = Image?.LicenseUrl;
        accommodation.ImageSourceUrl = Image?.SourceUrl;
        accommodation.ImageAltBs = Image?.AltBs;
        accommodation.ImageAltEn = Image?.AltEn;
    }
}

/// <summary>
/// Reads and validates SeedData/accommodations: one JSON array per destination, named by its slug (mostar.json).
/// The fields and an example for a new town are in the README of that folder.
/// </summary>
public static partial class CuratedAccommodations
{
    public const string FolderName = "accommodations";

    private static readonly string[] Properties =
    [
        "key", "destination", "name", "type", "location", "address", "descriptionBs", "descriptionEn", "pricePerNightKm",
        "priceApproximate", "priceCheckedOn", "priceSource", "contactLink", "phone", "externalId", "image"
    ];

    public static IReadOnlyList<(string Name, string Json)> ReadFiles(string folder) => SeedJson.ReadFiles(folder);

    /// <param name="today">Today by UTC. A price checked "tomorrow" passes, because that day starts earlier in Sarajevo.</param>
    public static IReadOnlyList<CuratedAccommodation> ParseFiles(IEnumerable<(string Name, string Json)> files, DateOnly today)
    {
        var records = new List<CuratedAccommodation>();
        var keys = new HashSet<string>(StringComparer.Ordinal);
        var ids = new HashSet<string>(StringComparer.Ordinal);
        foreach (var (name, json) in files)
            records.AddRange(Named($"{FolderName}/{name}", () => ParseFile(Path.GetFileNameWithoutExtension(name), json, today, keys, ids)));
        return records;
    }

    private static List<CuratedAccommodation> ParseFile(string slug, string json, DateOnly today, HashSet<string> keys, HashSet<string> ids)
    {
        if (!SlugPattern().IsMatch(slug)) throw Invalid("Fajl se mora zvati po slugu destinacije (npr. mostar.json).");
        using var document = JsonDocument.Parse(json);
        if (document.RootElement.ValueKind != JsonValueKind.Array) throw Invalid("Očekivan JSON niz objekata.");

        var records = new List<CuratedAccommodation>();
        foreach (var element in document.RootElement.EnumerateArray())
        {
            // Until the key is known to be good, the position is the only thing an editor can find the object by.
            var key = Named($"objekat br. {records.Count + 1}", () => ReadKey(element, slug, keys));
            records.Add(Named(key, () => Parse(element, key, slug, today, ids)));
        }

        return records;
    }

    private static string ReadKey(JsonElement element, string slug, HashSet<string> keys)
    {
        if (element.ValueKind != JsonValueKind.Object) throw Invalid("Očekivan JSON objekat.");
        var key = Text(element, "key", Accommodation.MaxKeyLength);
        if (!SlugPattern().IsMatch(key) || !key.StartsWith($"{slug}-", StringComparison.Ordinal))
            throw Invalid($"key mora početi sa \"{slug}-\" i imati samo mala slova, brojeve i crtice ({key}).");
        if (!keys.Add(key)) throw Invalid($"key {key} već postoji.");
        return key;
    }

    private static CuratedAccommodation Parse(JsonElement element, string key, string slug, DateOnly today, HashSet<string> ids)
    {
        var root = SeedJson.Object(element, null, Properties);
        var destination = Text(root, "destination", 180);
        if (destination != slug) throw Invalid($"destination mora biti kao naziv fajla ({slug}), a piše {destination}.");
        var name = Text(root, "name", Accommodation.MaxNameLength);
        var typeName = Text(root, "type", 16);
        if (!AccommodationTypes.TryParse(typeName, out var type))
            throw Invalid($"type: {typeName} nije poznat tip ({string.Join(", ", AccommodationTypes.All.Select(AccommodationTypes.NameOf))}).");
        var (latitude, longitude) = SeedJson.Location(root);
        var address = Text(root, "address", Accommodation.MaxAddressLength);
        var descriptionBs = Text(root, "descriptionBs", Accommodation.MaxDescriptionLength);
        var descriptionEn = Text(root, "descriptionEn", Accommodation.MaxDescriptionLength);

        var price = SeedJson.Range(Required(root, "pricePerNightKm"), "pricePerNightKm");
        if (!KmAmount.IsValid(price.Min, Accommodation.MaxPriceKm) || !KmAmount.IsValid(price.Max, Accommodation.MaxPriceKm))
            throw Invalid("pricePerNightKm: cijena je veća od nule i ima najviše dvije decimale.");
        var checkedOn = CheckedOn(root, today);
        var priceSource = HttpsUrl(root, "priceSource");

        var contactLink = OptionalWebUrl(root, "contactLink");
        var phone = OptionalText(root, "phone", Accommodation.MaxPhoneLength);
        if (phone is not null && !PhonePattern().IsMatch(phone)) throw Invalid($"phone: očekivan broj telefona ({phone}).");
        if (contactLink is null && phone is null) throw Invalid("Potreban je contactLink ili phone.");

        var externalId = OptionalText(root, "externalId", Accommodation.MaxExternalIdLength);
        if (externalId is not null && !OsmId().IsMatch(externalId)) throw Invalid($"externalId: očekivano npr. node/123 ({externalId}).");
        if (externalId is not null && !ids.Add(externalId)) throw Invalid($"externalId {externalId} već postoji kod drugog objekta.");

        var image = root.TryGetProperty("image", out var imageElement) ? SeedJson.Image(imageElement, OwnPhotoPath()) : null;
        return new CuratedAccommodation(key, destination, name, type, latitude, longitude, address, descriptionBs, descriptionEn,
            price, IsApproximate(root), checkedOn, priceSource, contactLink, phone, externalId, image);
    }

    private static DateOnly CheckedOn(JsonElement root, DateOnly today)
    {
        var value = Text(root, "priceCheckedOn", 10);
        if (!DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
            throw Invalid($"priceCheckedOn: očekivan datum godina-mjesec-dan, npr. 2026-12-26 ({value}).");
        return date <= today.AddDays(1) ? date : throw Invalid($"priceCheckedOn je u budućnosti ({value}).");
    }

    private static bool IsApproximate(JsonElement root)
    {
        if (!root.TryGetProperty("priceApproximate", out var value)) return true;
        return value.ValueKind is JsonValueKind.True or JsonValueKind.False
            ? value.GetBoolean()
            : throw Invalid("priceApproximate mora biti true ili false.");
    }

    // web/public/accommodations: only photos the object has explicitly allowed us to host.
    [GeneratedRegex("^/accommodations/(?:[a-z0-9-]+/)*[a-z0-9-]+\\.(?:jpg|jpeg|png|webp|avif)$", RegexOptions.CultureInvariant)]
    private static partial Regex OwnPhotoPath();

    [GeneratedRegex("^\\+?[0-9][0-9 ()/-]{5,}$", RegexOptions.CultureInvariant)]
    private static partial Regex PhonePattern();
}
