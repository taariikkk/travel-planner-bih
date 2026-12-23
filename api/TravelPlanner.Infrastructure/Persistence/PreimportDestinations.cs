using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace TravelPlanner.Api.Infrastructure.Persistence;

/// <summary>
/// The list of Wikidata Q-ids the preimport command imports ahead of time
/// (SeedData/preimport-destinations.json). The name only makes the file readable; the import
/// takes names, descriptions and classes from Wikidata and Wikipedia.
/// </summary>
public static partial class PreimportDestinations
{
    public const string FileName = "preimport-destinations.json";
    private const int MaxNameLength = 100;
    private const int MaxEntries = 500;

    public static IReadOnlyList<string> Load(string seedDataFolder) =>
        Parse(File.ReadAllText(Path.Combine(seedDataFolder, FileName)));

    public static IReadOnlyList<string> Parse(string json)
    {
        try
        {
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.ValueKind != JsonValueKind.Array) throw Invalid("Očekivan JSON niz.");
            if (document.RootElement.GetArrayLength() > MaxEntries) throw Invalid($"Najviše {MaxEntries} zapisa.");
            var qids = new List<string>();
            var seen = new HashSet<string>(StringComparer.Ordinal);
            foreach (var item in document.RootElement.EnumerateArray())
            {
                if (item.ValueKind != JsonValueKind.Object) throw Invalid("Očekivan objekat sa externalId i name.");
                var properties = item.EnumerateObject().Select(property => property.Name).ToArray();
                if (properties.Length != 2 || !properties.Contains("externalId") || !properties.Contains("name"))
                    throw Invalid("Svaki zapis ima tačno externalId i name.");

                var qid = item.GetProperty("externalId").GetString()?.Trim().ToUpperInvariant();
                if (qid is null || !QidPattern().IsMatch(qid) || !seen.Add(qid))
                    throw Invalid("Neispravan ili ponovljen externalId (Wikidata Q-id).");
                var name = item.GetProperty("name").GetString();
                if (string.IsNullOrWhiteSpace(name) || name.Length > MaxNameLength)
                    throw Invalid($"Neispravan naziv: {qid}.");

                qids.Add(qid);
            }

            return qids;
        }
        catch (Exception exception) when (exception is JsonException or InvalidOperationException)
        { throw Invalid($"Neispravan JSON: {exception.Message}"); }
    }

    private static ValidationException Invalid(string message) => new($"{FileName}: {message}");

    [GeneratedRegex("^Q[1-9][0-9]*$", RegexOptions.CultureInvariant)]
    private static partial Regex QidPattern();
}
