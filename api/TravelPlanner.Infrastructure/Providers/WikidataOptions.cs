namespace TravelPlanner.Infrastructure.Providers;

public sealed class WikidataOptions
{
    public const string SectionName = "Wikidata";

    public string BaseUrl { get; init; } = "https://www.wikidata.org/";
    public Dictionary<string, string> ClassTypeMappings { get; init; } = new(StringComparer.OrdinalIgnoreCase);
    /// <summary>
    /// "Instance of" (P31) class Q-id → its English label, for classes that are never a destination
    /// (stadium, airport, municipality, craft). A mapped class in ClassTypeMappings wins over these.
    /// </summary>
    public Dictionary<string, string> ExcludedClasses { get; init; } = new(StringComparer.OrdinalIgnoreCase);
    /// <summary>BiH entity Q-id → the region name stored on destinations (one level for every destination).</summary>
    public Dictionary<string, string> Regions { get; init; } = new(StringComparer.OrdinalIgnoreCase);
    /// <summary>How long a successful search result is reused; 0 turns the cache off.</summary>
    public int SearchCacheMinutes { get; init; } = 360;
}
