namespace TravelPlanner.Infrastructure.Providers;

public sealed class MapboxOptions
{
    public const string SectionName = "Mapbox";

    public string BaseUrl { get; init; } = "https://api.mapbox.com/";
    public string? AccessToken { get; init; }
    public int TimeoutSeconds { get; init; } = 10;
    /// <summary>
    /// 300 a day stays below the 10,000 Directions requests a month of an account without a payment method.
    /// Over that Mapbox turns off all of its services, the maps included.
    /// </summary>
    public int DailyRequestLimit { get; init; } = 300;
}
