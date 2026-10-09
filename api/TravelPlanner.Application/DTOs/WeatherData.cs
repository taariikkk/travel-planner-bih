namespace TravelPlanner.Application.DTOs;

public sealed record WeatherLocation(double Latitude, double Longitude);

public sealed record WeatherForecastDay(
    DateOnly Date,
    int WeatherCode,
    double? MinTemperatureC,
    double? MaxTemperatureC,
    double? PrecipitationProbabilityPercent,
    double? PrecipitationMm,
    double? MaxWindSpeedKmh);

public sealed record WeatherForecastData(string Timezone, IReadOnlyList<WeatherForecastDay> Days);

public sealed record MonthlyClimateData(string Timezone, int Month, double AverageTemperatureC);

public sealed record WeatherSectionResponse<T>(T Data, DateTimeOffset FetchedAt, bool IsStale);

public sealed record WeatherAttributionResponse(string Name, string Url, string License);

public sealed record WeatherResponse(
    double Latitude,
    double Longitude,
    DateOnly RequestedDate,
    string Timezone,
    WeatherSectionResponse<IReadOnlyList<WeatherForecastDay>>? Forecast,
    WeatherSectionResponse<MonthlyClimateResponse>? Climate,
    WeatherAttributionResponse Attribution);

public sealed record MonthlyClimateResponse(int Month, double AverageTemperatureC, string ReferencePeriod);

public sealed record WeatherCacheEntry(
    decimal Latitude,
    decimal Longitude,
    string SnapshotType,
    string PeriodKey,
    DateTimeOffset FetchedAt,
    DateTimeOffset ExpiresAt,
    string RawData);

public sealed class WeatherProviderException(string message, Exception? innerException = null)
    : Exception(message, innerException);
