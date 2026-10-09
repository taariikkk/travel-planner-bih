namespace TravelPlanner.Infrastructure.Providers;

public sealed class OpenMeteoOptions
{
    public const string SectionName = "OpenMeteo";

    public string ForecastBaseUrl { get; init; } = "https://api.open-meteo.com/";
    public string ArchiveBaseUrl { get; init; } = "https://archive-api.open-meteo.com/";
    public string UserAgent { get; init; } = "TravelPlannerBiH/1.0 (weather integration)";
    public int TimeoutSeconds { get; init; } = 15;
    public int MaxConcurrency { get; init; } = 4;
}
