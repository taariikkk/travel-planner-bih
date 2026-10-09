using System.Text.Json;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Application.Services;

public sealed class WeatherService(
    IWeatherProvider provider,
    IWeatherSnapshotRepository repository,
    WeatherOptions options,
    TimeProvider clock) : IWeatherService
{
    internal const string ForecastType = "forecast";
    internal const string ClimateType = "climate";
    private const string AttributionUrl = "https://open-meteo.com/";
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<WeatherResponse?> GetWeatherAsync(
        double latitude,
        double longitude,
        DateOnly date,
        CancellationToken cancellationToken)
    {
        var normalizedLatitude = Normalize(latitude, options.CoordinatePrecision);
        var normalizedLongitude = Normalize(longitude, options.CoordinatePrecision);
        var location = new WeatherLocation((double)normalizedLatitude, (double)normalizedLongitude);
        var now = clock.GetUtcNow();
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(now, TimeZoneInfo.FindSystemTimeZoneById(options.TimeZoneId)).Date);
        var forecastEligible = date >= today && date < today.AddDays(options.ForecastHorizonDays);
        var forecastDays = forecastEligible
            ? Math.Min(options.ForecastDays, options.ForecastHorizonDays - date.DayNumber + today.DayNumber)
            : 0;
        var forecastKey = date.ToString("yyyy-MM-dd");
        var climateKey = $"{options.ClimateStartYear}-{options.ClimateEndYear}-{date.Month:00}";

        WeatherCacheEntry? forecastCache = null;
        if (forecastEligible)
            forecastCache = await repository.GetAsync(normalizedLatitude, normalizedLongitude, ForecastType, forecastKey, cancellationToken);
        var climateCache = await repository.GetAsync(normalizedLatitude, normalizedLongitude, ClimateType, climateKey, cancellationToken);

        var forecastResult = forecastCache is null ? null : Read<WeatherForecastData>(forecastCache.RawData);
        var climateResult = climateCache is null ? null : Read<MonthlyClimateData>(climateCache.RawData);
        var forecastFresh = forecastCache is not null && forecastCache.ExpiresAt > now && forecastResult is not null;
        var climateFresh = climateCache is not null && climateCache.ExpiresAt > now && climateResult is not null;
        var forecastTask = forecastEligible && !forecastFresh
            ? provider.GetForecastAsync(location, date, forecastDays, cancellationToken)
            : null;
        var climateTask = !climateFresh
            ? provider.GetMonthlyClimateAsync(location, date.Month, options.ClimateStartYear, options.ClimateEndYear, cancellationToken)
            : null;

        if (!forecastFresh) forecastResult = null;
        if (!climateFresh) climateResult = null;
        var forecastStale = false;
        var climateStale = false;

        if (forecastTask is not null)
        {
            try
            {
                forecastResult = await forecastTask;
                forecastCache = CreateEntry(normalizedLatitude, normalizedLongitude, ForecastType, forecastKey,
                    now, now.AddMinutes(options.ForecastTtlMinutes), forecastResult);
                await repository.UpsertAsync(forecastCache, cancellationToken);
            }
            catch (WeatherProviderException)
            {
                forecastResult = forecastCache is null ? null : Read<WeatherForecastData>(forecastCache.RawData);
                forecastStale = forecastResult is not null;
            }
        }

        if (climateTask is not null)
        {
            try
            {
                climateResult = await climateTask;
                climateCache = CreateEntry(normalizedLatitude, normalizedLongitude, ClimateType, climateKey,
                    now, now.AddDays(options.ClimateTtlDays), climateResult);
                await repository.UpsertAsync(climateCache, cancellationToken);
            }
            catch (WeatherProviderException)
            {
                climateResult = climateCache is null ? null : Read<MonthlyClimateData>(climateCache.RawData);
                climateStale = climateResult is not null;
            }
        }

        if (forecastResult is null && climateResult is null) return null;
        var timezone = forecastResult?.Timezone ?? climateResult?.Timezone ?? options.TimeZoneId;
        var forecast = forecastResult is null || forecastCache is null
            ? null
            : new WeatherSectionResponse<IReadOnlyList<WeatherForecastDay>>(
                forecastResult.Days, forecastCache.FetchedAt, forecastStale);
        var climate = climateResult is null || climateCache is null
            ? null
            : new WeatherSectionResponse<MonthlyClimateResponse>(
                new(date.Month, climateResult.AverageTemperatureC,
                    $"{options.ClimateStartYear}–{options.ClimateEndYear}"),
                climateCache.FetchedAt, climateStale);
        return new((double)normalizedLatitude, (double)normalizedLongitude, date, timezone, forecast, climate,
            new("Open-Meteo", AttributionUrl, "CC BY 4.0"));
    }

    private static WeatherCacheEntry CreateEntry<T>(decimal latitude, decimal longitude, string type,
        string key, DateTimeOffset fetchedAt, DateTimeOffset expiresAt, T data) =>
        new(latitude, longitude, type, key, fetchedAt, expiresAt, JsonSerializer.Serialize(data, JsonOptions));

    private static T? Read<T>(string json)
    {
        try { return JsonSerializer.Deserialize<T>(json, JsonOptions); }
        catch (JsonException) { return default; }
    }

    private static decimal Normalize(double value, int precision) =>
        Math.Round((decimal)value, precision, MidpointRounding.AwayFromZero);
}
