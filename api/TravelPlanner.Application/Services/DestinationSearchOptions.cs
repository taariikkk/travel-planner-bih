namespace TravelPlanner.Application.Services;

public sealed class DestinationSearchOptions
{
    public const string SectionName = "DestinationSearch";

    /// <summary>
    /// Imports one search may start. Each import makes several Wikimedia calls through the shared
    /// 2 req/s gate, so a high value lets one search block everyone else's.
    /// </summary>
    public int MaxFallbackImports { get; init; } = 3;
}
