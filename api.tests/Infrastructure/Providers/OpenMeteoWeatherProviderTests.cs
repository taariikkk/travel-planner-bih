using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Infrastructure.Providers;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Providers;

public sealed class OpenMeteoWeatherProviderTests
{
    [Fact]
    public async Task Forecast_builds_expected_query_and_maps_daily_values()
    {
        var handler = new Handler(request => Json("""
            {"timezone":"Europe/Sarajevo","daily":{"time":["2026-10-09","2026-10-10"],"weather_code":[1,63],"temperature_2m_min":[7.5,8.0],"temperature_2m_max":[18.2,16.0],"precipitation_probability_max":[10,80],"precipitation_sum":[0,4.5],"wind_speed_10m_max":[12,18]}}
            """));

        var result = await Provider(handler).GetForecastAsync(new(43.8563, 18.4131), new(2026, 10, 9), 2, default);

        Assert.Equal("Europe/Sarajevo", result.Timezone);
        Assert.Equal(2, result.Days.Count);
        Assert.Equal(63, result.Days[1].WeatherCode);
        Assert.Equal(4.5, result.Days[1].PrecipitationMm);
        var uri = Assert.Single(handler.Urls);
        Assert.Contains("start_date=2026-10-09", uri.Query);
        Assert.Contains("end_date=2026-10-10", uri.Query);
        Assert.Contains("timezone=auto", uri.Query);
    }

    [Fact]
    public async Task Climate_uses_every_year_handles_leap_February_and_averages_yearly_means()
    {
        var handler = new Handler(request =>
        {
            var query = Query(request.RequestUri!);
            var start = DateOnly.Parse(query["start_date"]);
            var end = DateOnly.Parse(query["end_date"]);
            var days = end.DayNumber - start.DayNumber + 1;
            var temperature = start.Year - 1990;
            return Json(JsonSerializer.Serialize(new
            {
                timezone = "Europe/Sarajevo",
                daily = new { time = Enumerable.Range(0, days).Select(index => start.AddDays(index).ToString("yyyy-MM-dd")), temperature_2m_mean = Enumerable.Repeat(temperature, days) }
            }));
        });

        var result = await Provider(handler).GetMonthlyClimateAsync(new(43.8563, 18.4131), 2, 1991, 2020, default);

        Assert.Equal(15.5, result.AverageTemperatureC);
        Assert.Equal(30, handler.Urls.Count);
        Assert.Contains(handler.Urls, uri => uri.Query.Contains("start_date=2020-02-01") && uri.Query.Contains("end_date=2020-02-29"));
        Assert.All(handler.Urls, uri => Assert.Contains("models=era5_land", uri.Query));
    }

    [Theory]
    [InlineData("not-json", HttpStatusCode.OK)]
    [InlineData("{}", HttpStatusCode.ServiceUnavailable)]
    [InlineData("{}", HttpStatusCode.TooManyRequests)]
    public async Task Provider_converts_invalid_json_and_http_failures(string body, HttpStatusCode status)
    {
        var handler = new Handler(_ => new(status) { Content = new StringContent(body) });
        await Assert.ThrowsAsync<WeatherProviderException>(() =>
            Provider(handler).GetForecastAsync(new(43, 18), new(2026, 10, 9), 1, default));
    }

    [Fact]
    public async Task Provider_converts_http_timeout_to_controlled_error()
    {
        var provider = new OpenMeteoWeatherProvider(
            new Factory(new BlockingHandler(), TimeSpan.FromMilliseconds(20)), new Gate());

        var error = await Assert.ThrowsAsync<WeatherProviderException>(() =>
            provider.GetForecastAsync(new(43, 18), new(2026, 10, 9), 1, default));

        Assert.Contains("timed out", error.Message, StringComparison.OrdinalIgnoreCase);
    }

    private static OpenMeteoWeatherProvider Provider(Handler handler) =>
        new(new Factory(handler), new Gate());

    private static HttpResponseMessage Json(string body) =>
        new(HttpStatusCode.OK) { Content = new StringContent(body) };

    private static Dictionary<string, string> Query(Uri uri) => uri.Query.TrimStart('?').Split('&')
        .Select(part => part.Split('=', 2)).ToDictionary(part => part[0], part => Uri.UnescapeDataString(part[1]));

    private sealed class Factory(HttpMessageHandler handler, TimeSpan? timeout = null) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name)
        {
            var host = name == OpenMeteoWeatherProvider.ArchiveClientName ? "archive-api.open-meteo.com" : "api.open-meteo.com";
            return new(handler, disposeHandler: false)
            {
                BaseAddress = new Uri($"https://{host}/"),
                Timeout = timeout ?? Timeout.InfiniteTimeSpan
            };
        }
    }

    private sealed class Gate : IOpenMeteoRequestGate
    {
        public Task<T> RunAsync<T>(Func<CancellationToken, Task<T>> action, CancellationToken cancellationToken) => action(cancellationToken);
    }

    private sealed class Handler(Func<HttpRequestMessage, HttpResponseMessage> response) : HttpMessageHandler
    {
        public ConcurrentBag<Uri> Urls { get; } = [];
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Urls.Add(request.RequestUri!);
            return Task.FromResult(response(request));
        }
    }

    private sealed class BlockingHandler : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            await Task.Delay(Timeout.InfiniteTimeSpan, cancellationToken);
            throw new InvalidOperationException("Unreachable");
        }
    }
}
