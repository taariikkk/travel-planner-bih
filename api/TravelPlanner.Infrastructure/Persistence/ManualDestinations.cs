using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Hosting;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Api.Infrastructure.Persistence;

/// <summary>
/// The manual layer for imported destinations, read once from SeedData/manual-destinations.json.
/// It corrects records by Wikidata Q-id and never creates one: a Q-id that is not imported yet is
/// corrected by the import itself (DestinationImportService applies this layer last).
/// </summary>
public sealed partial class ManualDestinations : IManualDestinationOverrides
{
    public const string FileName = "manual-destinations.json";
    // The destination types the web app knows (web/app/explore/type-icon.tsx).
    internal static readonly HashSet<string> Types = new(StringComparer.Ordinal) { "grad", "planina", "selo", "jezero", "rijeka", "more", "ostalo" };
    private const int MaxTags = 20;
    private const int MaxTagLength = 50;
    private const int MaxNoteLength = 500;

    private readonly Dictionary<string, ManualDestinationOverride> byQid;

    private ManualDestinations(IReadOnlyList<ManualDestinationOverride> items)
    {
        All = items;
        byQid = items.ToDictionary(item => item.ExternalId, StringComparer.OrdinalIgnoreCase);
    }

    public IReadOnlyCollection<ManualDestinationOverride> All { get; }

    public ManualDestinationOverride? Find(string externalId) => byQid.GetValueOrDefault(externalId);

    public static ManualDestinations Load(IHostEnvironment environment) =>
        Parse(File.ReadAllText(Path.Combine(environment.ContentRootPath, "SeedData", FileName)));

    /// <summary>Applies the layer to the given records and returns how many were corrected.</summary>
    public static int Apply(IManualDestinationOverrides overrides, IEnumerable<Destination> destinations)
    {
        var applied = 0;
        foreach (var destination in destinations)
        {
            if (string.IsNullOrWhiteSpace(destination.ExternalId) || overrides.Find(destination.ExternalId) is not { } manual)
                continue;
            manual.ApplyTo(destination);
            applied++;
        }

        return applied;
    }

    public static ManualDestinations Parse(string json)
    {
        try
        {
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.ValueKind != JsonValueKind.Array) throw Invalid("Očekivan JSON niz.");
            var items = new List<ManualDestinationOverride>();
            var qids = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var item in document.RootElement.EnumerateArray())
            {
                if (item.ValueKind != JsonValueKind.Object) throw Invalid("Očekivan objekat destinacije.");
                var properties = item.EnumerateObject().ToArray();
                if (properties.Select(p => p.Name).Distinct().Count() != properties.Length
                    || properties.Any(p => p.Name is not ("externalId" or "note" or "fields")))
                    throw Invalid("Nepoznata ili ponovljena svojstva destinacije.");

                var qid = item.GetProperty("externalId").GetString()?.Trim().ToUpperInvariant();
                if (qid is null || !QidPattern().IsMatch(qid) || !qids.Add(qid)) throw Invalid("Neispravan ili ponovljen externalId (Wikidata Q-id).");
                if (item.TryGetProperty("note", out var note) && (note.ValueKind != JsonValueKind.String || note.GetString()!.Length > MaxNoteLength))
                    throw Invalid($"Neispravna napomena: {qid}.");

                items.Add(ReadFields(qid, item.GetProperty("fields")));
            }

            return new ManualDestinations(items);
        }
        catch (Exception exception) when (exception is JsonException or KeyNotFoundException or InvalidOperationException)
        { throw Invalid($"Neispravan JSON: {exception.Message}"); }
    }

    private static ManualDestinationOverride ReadFields(string qid, JsonElement fields)
    {
        if (fields.ValueKind != JsonValueKind.Object) throw Invalid($"Polja moraju biti objekat: {qid}.");
        string? type = null;
        List<string>? tags = null;
        bool? eligible = null;
        bool? isDestination = null;
        foreach (var field in fields.EnumerateObject())
        {
            switch (field.Name)
            {
                case "type" when type is null:
                    type = field.Value.GetString();
                    if (type is null || !Types.Contains(type)) throw Invalid($"Nepoznat tip: {qid}.");
                    break;
                case "tags" when tags is null:
                    tags = field.Value.EnumerateArray().Select(tag => tag.GetString()!).ToList();
                    if (tags.Count > MaxTags || tags.Any(tag => string.IsNullOrWhiteSpace(tag) || tag.Length > MaxTagLength)
                        || tags.Distinct(StringComparer.Ordinal).Count() != tags.Count)
                        throw Invalid($"Neispravni tagovi: {qid}.");
                    break;
                case "isRecommendationEligible" when eligible is null:
                    eligible = field.Value.GetBoolean();
                    break;
                case "isDestination" when isDestination is null:
                    isDestination = field.Value.GetBoolean();
                    break;
                default:
                    throw Invalid($"Nepoznato ili ponovljeno polje {field.Name}: {qid}.");
            }
        }

        if (type is null && tags is null && eligible is null && isDestination is null) throw Invalid($"Bez ijednog polja: {qid}.");
        if (isDestination == false && eligible == true) throw Invalid($"Zapis koji nije destinacija ne može biti u preporukama: {qid}.");
        return new ManualDestinationOverride(qid, type, tags, eligible, isDestination);
    }

    private static ValidationException Invalid(string message) => new($"{FileName}: {message}");

    [GeneratedRegex("^Q[1-9][0-9]*$", RegexOptions.CultureInvariant)]
    private static partial Regex QidPattern();
}
