using System.Text.Json;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

public sealed class WeatherServiceTests
{
    private static readonly DateTimeOffset Now = new(2026, 10, 9, 10, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task Fresh_cache_avoids_provider_and_normalizes_coordinates()
    {
        var repository = new Repository();
        repository.Add(Entry(43.8563m, 18.4131m, "forecast", "2026-10-09", Now.AddMinutes(30), Forecast()));
        repository.Add(Entry(43.8563m, 18.4131m, "climate", "1991-2020-10", Now.AddDays(20), Climate()));
        var provider = new Provider();

        var result = await Service(repository, provider).GetWeatherAsync(43.85634, 18.41314, new(2026, 10, 9), default);

        Assert.NotNull(result);
        Assert.Equal(43.8563, result.Latitude);
        Assert.Equal(0, provider.ForecastCalls + provider.ClimateCalls);
        Assert.False(result.Forecast!.IsStale);
    }

    [Fact]
    public async Task Expired_entries_refresh_with_separate_ttls()
    {
        var repository = new Repository();
        repository.Add(Entry(43m, 18m, "forecast", "2026-10-09", Now.AddMinutes(-1), Forecast()));
        repository.Add(Entry(43m, 18m, "climate", "1991-2020-10", Now.AddMinutes(-1), Climate()));
        var provider = new Provider();

        var result = await Service(repository, provider).GetWeatherAsync(43, 18, new(2026, 10, 9), default);

        Assert.NotNull(result);
        Assert.Equal(1, provider.ForecastCalls);
        Assert.Equal(1, provider.ClimateCalls);
        Assert.Equal(Now.AddMinutes(60), repository.Items[(43m, 18m, "forecast", "2026-10-09")].ExpiresAt);
        Assert.Equal(Now.AddDays(365), repository.Items[(43m, 18m, "climate", "1991-2020-10")].ExpiresAt);
    }

    [Fact]
    public async Task Date_outside_horizon_returns_climate_only()
    {
        var provider = new Provider();
        var result = await Service(new(), provider).GetWeatherAsync(43, 18, new(2027, 7, 1), default);
        Assert.NotNull(result);
        Assert.Null(result.Forecast);
        Assert.NotNull(result.Climate);
        Assert.Equal(0, provider.ForecastCalls);
    }

    [Theory]
    [InlineData("2026-10-09", 7)]
    [InlineData("2026-10-23", 2)]
    [InlineData("2026-10-24", 1)]
    public async Task Forecast_is_limited_to_seven_days_and_the_sixteen_day_horizon(
        string requestedDate,
        int expectedDays)
    {
        var provider = new Provider();

        await Service(new(), provider).GetWeatherAsync(43, 18, DateOnly.Parse(requestedDate), default);

        Assert.Equal(expectedDays, provider.ForecastDaysRequested);
    }

    [Fact]
    public async Task Provider_failure_uses_stale_cache_and_returns_null_without_any_cache()
    {
        var repository = new Repository();
        repository.Add(Entry(43m, 18m, "forecast", "2026-10-09", Now.AddMinutes(-1), Forecast()));
        repository.Add(Entry(43m, 18m, "climate", "1991-2020-10", Now.AddMinutes(-1), Climate()));
        var provider = new Provider { Fail = true };
        var stale = await Service(repository, provider).GetWeatherAsync(43, 18, new(2026, 10, 9), default);
        var empty = await Service(new(), provider).GetWeatherAsync(44, 17, new(2026, 10, 9), default);
        Assert.True(stale!.Forecast!.IsStale);
        Assert.True(stale.Climate!.IsStale);
        Assert.Null(empty);
    }

    private static WeatherService Service(Repository repository, Provider provider) => new(provider, repository,
        new WeatherOptions(), new Clock());
    private static WeatherForecastData Forecast() => new("Europe/Sarajevo", [new(new(2026, 10, 9), 1, 7, 18, 10, 0, 12)]);
    private static MonthlyClimateData Climate() => new("Europe/Sarajevo", 10, 13.4);
    private static WeatherCacheEntry Entry<T>(decimal lat, decimal lng, string type, string key, DateTimeOffset expires, T data) =>
        new(lat, lng, type, key, Now, expires, JsonSerializer.Serialize(data, new JsonSerializerOptions(JsonSerializerDefaults.Web)));

    private sealed class Clock : TimeProvider { public override DateTimeOffset GetUtcNow() => Now; }
    private sealed class Provider : IWeatherProvider
    {
        public int ForecastCalls { get; private set; }
        public int ClimateCalls { get; private set; }
        public int ForecastDaysRequested { get; private set; }
        public bool Fail { get; init; }
        public Task<WeatherForecastData> GetForecastAsync(WeatherLocation location, DateOnly startDate, int days, CancellationToken cancellationToken)
        {
            ForecastCalls++;
            ForecastDaysRequested = days;
            return Fail ? Task.FromException<WeatherForecastData>(new WeatherProviderException("failed")) : Task.FromResult(Forecast());
        }
        public Task<MonthlyClimateData> GetMonthlyClimateAsync(WeatherLocation location, int month, int startYear, int endYear, CancellationToken cancellationToken)
        {
            ClimateCalls++;
            return Fail ? Task.FromException<MonthlyClimateData>(new WeatherProviderException("failed")) : Task.FromResult(Climate() with { Month = month });
        }
    }
    private sealed class Repository : IWeatherSnapshotRepository
    {
        public Dictionary<(decimal, decimal, string, string), WeatherCacheEntry> Items { get; } = [];
        public void Add(WeatherCacheEntry entry) => Items[(entry.Latitude, entry.Longitude, entry.SnapshotType, entry.PeriodKey)] = entry;
        public Task<WeatherCacheEntry?> GetAsync(decimal latitude, decimal longitude, string snapshotType, string periodKey, CancellationToken cancellationToken) =>
            Task.FromResult(Items.GetValueOrDefault((latitude, longitude, snapshotType, periodKey)));
        public Task UpsertAsync(WeatherCacheEntry entry, CancellationToken cancellationToken) { Add(entry); return Task.CompletedTask; }
    }
}
