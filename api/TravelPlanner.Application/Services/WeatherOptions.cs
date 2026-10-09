namespace TravelPlanner.Application.Services;

public sealed class WeatherOptions
{
    public const string SectionName = "Weather";

    public int ForecastDays { get; init; } = 7;
    public int ForecastHorizonDays { get; init; } = 16;
    public int ForecastTtlMinutes { get; init; } = 60;
    public int ClimateTtlDays { get; init; } = 365;
    public int ClimateStartYear { get; init; } = 1991;
    public int ClimateEndYear { get; init; } = 2020;
    public int CoordinatePrecision { get; init; } = 4;
    public string TimeZoneId { get; init; } = "Europe/Sarajevo";
}
