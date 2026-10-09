using System.Globalization;
using System.Net;
using System.Text.Json;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Infrastructure.Providers;

public sealed class OpenMeteoWeatherProvider(
    IHttpClientFactory httpClientFactory,
    IOpenMeteoRequestGate requestGate) : IWeatherProvider
{
    public const string ForecastClientName = "OpenMeteoForecast";
    public const string ArchiveClientName = "OpenMeteoArchive";

    public async Task<WeatherForecastData> GetForecastAsync(
        WeatherLocation location,
        DateOnly startDate,
        int days,
        CancellationToken cancellationToken)
    {
        var endDate = startDate.AddDays(days - 1);
        var uri = string.Create(CultureInfo.InvariantCulture,
            $"v1/forecast?latitude={location.Latitude:R}&longitude={location.Longitude:R}&start_date={startDate:yyyy-MM-dd}&end_date={endDate:yyyy-MM-dd}&daily=weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max,precipitation_sum,wind_speed_10m_max&temperature_unit=celsius&wind_speed_unit=kmh&precipitation_unit=mm&timezone=auto");
        using var document = await GetDocumentAsync(ForecastClientName, uri, cancellationToken);
        var root = document.RootElement;
        try
        {
            var timezone = RequiredString(root, "timezone");
            var daily = root.GetProperty("daily");
            var dates = RequiredDateArray(daily, "time");
            var codes = RequiredIntArray(daily, "weather_code", dates.Length);
            var minimums = NullableDoubleArray(daily, "temperature_2m_min", dates.Length);
            var maximums = NullableDoubleArray(daily, "temperature_2m_max", dates.Length);
            var probabilities = NullableDoubleArray(daily, "precipitation_probability_max", dates.Length);
            var precipitation = NullableDoubleArray(daily, "precipitation_sum", dates.Length);
            var winds = NullableDoubleArray(daily, "wind_speed_10m_max", dates.Length);
            if (dates.Length is 0 || dates.Length > days)
                throw new WeatherProviderException("Open-Meteo forecast contains an invalid number of days.");
            return new(timezone, dates.Select((date, index) => new WeatherForecastDay(
                date, codes[index], minimums[index], maximums[index], probabilities[index],
                precipitation[index], winds[index])).ToArray());
        }
        catch (WeatherProviderException) { throw; }
        catch (Exception exception) when (exception is JsonException or KeyNotFoundException or InvalidOperationException or FormatException)
        {
            throw new WeatherProviderException("Open-Meteo forecast returned an invalid response.", exception);
        }
    }

    public async Task<MonthlyClimateData> GetMonthlyClimateAsync(
        WeatherLocation location,
        int month,
        int startYear,
        int endYear,
        CancellationToken cancellationToken)
    {
        var tasks = Enumerable.Range(startYear, endYear - startYear + 1)
            .Select(year => GetMonthlyMeanAsync(location, year, month, cancellationToken))
            .ToArray();
        try
        {
            var yearly = await Task.WhenAll(tasks);
            if (yearly.Length == 0 || yearly.Any(item => !double.IsFinite(item.Average)))
                throw new WeatherProviderException("Open-Meteo climate response did not contain enough temperature data.");
            return new(yearly[0].Timezone, month, Math.Round(yearly.Average(item => item.Average), 1));
        }
        catch (WeatherProviderException) { throw; }
        catch (OperationCanceledException) { throw; }
        catch (Exception exception)
        {
            throw new WeatherProviderException("Open-Meteo climate data is currently unavailable.", exception);
        }
    }

    private async Task<(string Timezone, double Average)> GetMonthlyMeanAsync(
        WeatherLocation location,
        int year,
        int month,
        CancellationToken cancellationToken)
    {
        var start = new DateOnly(year, month, 1);
        var end = new DateOnly(year, month, DateTime.DaysInMonth(year, month));
        var uri = string.Create(CultureInfo.InvariantCulture,
            $"v1/archive?latitude={location.Latitude:R}&longitude={location.Longitude:R}&start_date={start:yyyy-MM-dd}&end_date={end:yyyy-MM-dd}&daily=temperature_2m_mean&temperature_unit=celsius&timezone=auto&models=era5_land");
        using var document = await GetDocumentAsync(ArchiveClientName, uri, cancellationToken);
        try
        {
            var root = document.RootElement;
            var timezone = RequiredString(root, "timezone");
            var daily = root.GetProperty("daily");
            var dates = RequiredDateArray(daily, "time");
            var temperatures = NullableDoubleArray(daily, "temperature_2m_mean", dates.Length)
                .Where(value => value is not null).Select(value => value!.Value).ToArray();
            if (dates.Length != DateTime.DaysInMonth(year, month) || temperatures.Length != dates.Length)
                throw new WeatherProviderException("Open-Meteo climate response is incomplete.");
            return (timezone, temperatures.Average());
        }
        catch (WeatherProviderException) { throw; }
        catch (Exception exception) when (exception is JsonException or KeyNotFoundException or InvalidOperationException or FormatException)
        {
            throw new WeatherProviderException("Open-Meteo climate returned an invalid response.", exception);
        }
    }

    private async Task<JsonDocument> GetDocumentAsync(string clientName, string uri, CancellationToken cancellationToken)
    {
        try
        {
            return await requestGate.RunAsync(async token =>
            {
                using var response = await httpClientFactory.CreateClient(clientName).GetAsync(uri, token);
                if (response.StatusCode == HttpStatusCode.TooManyRequests)
                    throw new WeatherProviderException("Open-Meteo rate limit was reached.");
                if (!response.IsSuccessStatusCode)
                    throw new WeatherProviderException("Open-Meteo is currently unavailable.");
                return await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(token), cancellationToken: token);
            }, cancellationToken);
        }
        catch (WeatherProviderException) { throw; }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            throw new WeatherProviderException("Open-Meteo request timed out.");
        }
        catch (OperationCanceledException) { throw; }
        catch (Exception exception) when (exception is HttpRequestException or JsonException)
        {
            throw new WeatherProviderException("Open-Meteo returned an invalid response.", exception);
        }
    }

    private static string RequiredString(JsonElement element, string name)
    {
        var value = element.GetProperty(name).GetString();
        return string.IsNullOrWhiteSpace(value)
            ? throw new WeatherProviderException($"Open-Meteo response is missing {name}.")
            : value;
    }

    private static DateOnly[] RequiredDateArray(JsonElement element, string name) =>
        element.GetProperty(name).EnumerateArray()
            .Select(item => DateOnly.ParseExact(item.GetString()!, "yyyy-MM-dd", CultureInfo.InvariantCulture))
            .ToArray();

    private static int[] RequiredIntArray(JsonElement element, string name, int expectedLength)
    {
        var values = element.GetProperty(name).EnumerateArray().Select(item => item.GetInt32()).ToArray();
        return values.Length == expectedLength ? values : throw new WeatherProviderException($"Open-Meteo {name} length is invalid.");
    }

    private static double?[] NullableDoubleArray(JsonElement element, string name, int expectedLength)
    {
        var values = element.GetProperty(name).EnumerateArray()
            .Select(item => item.ValueKind == JsonValueKind.Null ? (double?)null : item.GetDouble()).ToArray();
        return values.Length == expectedLength ? values : throw new WeatherProviderException($"Open-Meteo {name} length is invalid.");
    }
}
