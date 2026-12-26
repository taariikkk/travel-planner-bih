using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace TravelPlanner.Api.Infrastructure.Persistence;

/// <summary>A KM (BAM) amount range: per person per day in a budget, per room per night for accommodation.</summary>
public sealed record KmRange(decimal Min, decimal Max);

public sealed record CuratedImage(string Url, string Author, string License, string? LicenseUrl, string SourceUrl, string AltBs, string AltEn);

/// <summary>
/// What the readers of SeedData share. The files are written by hand, so every refusal names the field, and
/// <see cref="Named{T}"/> adds the file and the record.
/// </summary>
internal static partial class SeedJson
{
    // Bosnia and Herzegovina (about 42.56-45.28 N, 15.72-19.62 E) with a small margin, as /api/weather uses.
    private const double MinLatitude = 42.4, MaxLatitude = 45.4, MinLongitude = 15.6, MaxLongitude = 19.8;
    private const int MaxUrlLength = 2_000;
    public const int MaxShortTextLength = 300;
    private const decimal MaxKm = 10_000;

    /// <summary>Reads every *.json file of the folder in a stable (ordinal) order.</summary>
    public static IReadOnlyList<(string Name, string Json)> ReadFiles(string folder) =>
        Directory.GetFiles(folder, "*.json")
            .OrderBy(path => path, StringComparer.Ordinal)
            .Select(path => (Path.GetFileName(path), File.ReadAllText(path)))
            .ToArray();

    /// <summary>Runs <paramref name="read"/> and puts <paramref name="source"/> in front of whatever it refuses.</summary>
    public static T Named<T>(string source, Func<T> read)
    {
        try { return read(); }
        catch (ValidationException exception) { throw new ValidationException($"{source}: {exception.Message}"); }
        catch (Exception exception) when (exception is JsonException or KeyNotFoundException or InvalidOperationException or FormatException)
        { throw new ValidationException($"{source}: Neispravan JSON: {exception.Message}"); }
    }

    /// <summary>An object with no other fields than the allowed ones. <paramref name="name"/> is null for the record itself.</summary>
    public static JsonElement Object(JsonElement element, string? name, params IReadOnlyCollection<string> allowed)
    {
        if (element.ValueKind != JsonValueKind.Object) throw Invalid(name is null ? "Očekivan JSON objekat." : $"{name} mora biti objekat.");
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var property in element.EnumerateObject())
        {
            var path = name is null ? property.Name : $"{name}.{property.Name}";
            if (!allowed.Contains(property.Name, StringComparer.Ordinal)) throw Invalid($"Nepoznato svojstvo: {path}.");
            if (!seen.Add(property.Name)) throw Invalid($"Ponovljeno svojstvo: {path}.");
        }
        return element;
    }

    public static JsonElement Required(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) ? value : throw Invalid($"Nedostaje {name}.");

    public static string Text(JsonElement element, string name, int maxLength) =>
        OptionalText(element, name, maxLength) ?? throw Invalid($"Nedostaje {name}.");

    public static string? OptionalText(JsonElement element, string name, int maxLength)
    {
        if (!element.TryGetProperty(name, out var value)) return null;
        var text = value.ValueKind == JsonValueKind.String ? value.GetString() : throw Invalid($"{name} mora biti tekst.");
        if (string.IsNullOrWhiteSpace(text) || text.Length > maxLength || text != text.Trim())
            throw Invalid($"{name}: prazan, predug (najviše {maxLength} znakova) ili sa razmacima na krajevima.");
        return text;
    }

    public static List<string> Strings(JsonElement element, string name)
    {
        if (element.ValueKind != JsonValueKind.Array) throw Invalid($"{name} mora biti niz.");
        var values = element.EnumerateArray().Select(item => item.GetString()).ToList();
        if (values.Any(string.IsNullOrWhiteSpace) || values.Distinct(StringComparer.Ordinal).Count() != values.Count)
            throw Invalid($"{name}: prazne ili ponovljene vrijednosti.");
        return values!;
    }

    public static KmRange Range(JsonElement element, string name)
    {
        if (element.ValueKind != JsonValueKind.Array || element.GetArrayLength() != 2
            || element.EnumerateArray().Any(item => item.ValueKind != JsonValueKind.Number)) throw Invalid($"{name}: očekivan [min, max].");
        var min = element[0].GetDecimal();
        var max = element[1].GetDecimal();
        if (min < 0 || max < min || max > MaxKm) throw Invalid($"{name}: vrijedi 0 <= min <= max <= {MaxKm}.");
        return new KmRange(min, max);
    }

    /// <summary>The "location" of a record. Swapped coordinates land outside BiH, so they are refused too.</summary>
    public static (double Latitude, double Longitude) Location(JsonElement root)
    {
        var location = Object(Required(root, "location"), "location", "latitude", "longitude");
        var latitude = Number(location, "latitude");
        var longitude = Number(location, "longitude");
        if (latitude is < MinLatitude or > MaxLatitude || longitude is < MinLongitude or > MaxLongitude)
            throw Invalid("location nije u Bosni i Hercegovini (provjeri da latitude i longitude nisu zamijenjene).");
        return (latitude, longitude);
    }

    /// <summary>A photo with its full credit. <paramref name="ownPath"/> also lets in a file on our own site.</summary>
    public static CuratedImage Image(JsonElement element, Regex? ownPath = null)
    {
        var image = Object(element, "image", "url", "author", "license", "licenseUrl", "sourceUrl", "altBs", "altEn");
        var url = Text(image, "url", MaxUrlLength);
        return new CuratedImage(ownPath?.IsMatch(url) == true ? url : HttpsUrl(url, "url"),
            Text(image, "author", 200), Text(image, "license", 100),
            OptionalText(image, "licenseUrl", MaxUrlLength) is { } licenseUrl ? HttpsUrl(licenseUrl, "licenseUrl") : null,
            HttpsUrl(Text(image, "sourceUrl", MaxUrlLength), "sourceUrl"),
            Text(image, "altBs", MaxShortTextLength), Text(image, "altEn", MaxShortTextLength));
    }

    public static string HttpsUrl(JsonElement element, string name) => HttpsUrl(Text(element, name, MaxUrlLength), name);

    /// <summary>A link of the object itself: some small places still have no https page.</summary>
    public static string? OptionalWebUrl(JsonElement element, string name)
    {
        var value = OptionalText(element, name, MaxUrlLength);
        if (value is null || IsUrl(value, Uri.UriSchemeHttps) || IsUrl(value, Uri.UriSchemeHttp)) return value;
        throw Invalid($"{name}: očekivan http(s) link ({value}).");
    }

    private static string HttpsUrl(string value, string name) =>
        IsUrl(value, Uri.UriSchemeHttps) ? value : throw Invalid($"{name}: dozvoljen je samo HTTPS link ({value}).");

    private static bool IsUrl(string value, string scheme) =>
        Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme == scheme && !string.IsNullOrEmpty(uri.Host);

    private static double Number(JsonElement element, string name)
    {
        var value = Required(element, name);
        return value.ValueKind == JsonValueKind.Number ? value.GetDouble() : throw Invalid($"{name} mora biti broj.");
    }

    public static ValidationException Invalid(string message) => new(message);

    [GeneratedRegex("^[a-z0-9]+(?:-[a-z0-9]+)*$", RegexOptions.CultureInvariant)]
    public static partial Regex SlugPattern();

    [GeneratedRegex("^(node|way|relation)/[1-9][0-9]*$", RegexOptions.CultureInvariant)]
    public static partial Regex OsmId();
}
