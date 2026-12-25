using System.Net;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Infrastructure.Providers;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Providers;

public sealed class MapboxDirectionsProviderTests
{
    /// <summary>Two legs on one walk: the first in two steps that share a point, each closed by an "arrive" step of one repeated point.</summary>
    private const string TwoLegs = """
        {
          "code": "Ok",
          "waypoints": [
            { "location": [17.8150, 43.3373], "distance": 4.2 },
            { "location": [17.8170, 43.3380], "distance": 412.5 },
            { "location": [17.8190, 43.3400], "distance": 0 }
          ],
          "routes": [{
            "distance": 700.5,
            "duration": 500.25,
            "legs": [
              { "distance": 300.5, "duration": 210.25, "steps": [
                { "geometry": { "type": "LineString", "coordinates": [[17.8150,43.3373],[17.8160,43.3376]] } },
                { "geometry": { "type": "LineString", "coordinates": [[17.8160,43.3376],[17.8170,43.3380]] } },
                { "geometry": { "type": "LineString", "coordinates": [[17.8170,43.3380],[17.8170,43.3380]] } }
              ] },
              { "distance": 400, "duration": 290, "steps": [
                { "geometry": { "type": "LineString", "coordinates": [[17.8170,43.3380],[17.8190,43.3400]] } },
                { "geometry": { "type": "LineString", "coordinates": [[17.8190,43.3400],[17.8190,43.3400]] } }
              ] }
            ]
          }]
        }
        """;

    private static readonly RouteCoordinate[] ThreePlaces = [new(43.3373, 17.8150), new(43.3380, 17.8170), new(43.3400, 17.8190)];

    [Fact]
    public async Task Asks_for_every_leg_with_its_own_geometry()
    {
        var handler = new RecordingHandler(HttpStatusCode.OK, TwoLegs);

        await CreateProvider(handler).GetRouteAsync(ThreePlaces, RouteTravelMode.Walking, default);

        Assert.Contains("/directions/v5/mapbox/walking/17.815,43.3373;17.817,43.338;17.819,43.34", handler.RequestUri!.AbsoluteUri);
        foreach (var parameter in new[] { "geometries=geojson", "steps=true", "overview=false", "continue_straight=false", "alternatives=false", "access_token=test-token" })
            Assert.Contains(parameter, handler.RequestUri.Query);
    }

    [Fact]
    public async Task Returns_one_leg_between_each_pair_of_waypoints()
    {
        var result = await CreateProvider(new RecordingHandler(HttpStatusCode.OK, TwoLegs))
            .GetRouteAsync(ThreePlaces, RouteTravelMode.Walking, default);

        Assert.True(result.IsSuccess);
        Assert.Null(result.Reason);
        Assert.Equal([300.5, 400], result.Route!.Legs.Select(leg => leg.DistanceMeters));
        Assert.Equal([210.25, 290], result.Route.Legs.Select(leg => leg.DurationSeconds));
        Assert.Equal([new(43.3373, 17.8150), new(43.3376, 17.8160), new(43.3380, 17.8170)], result.Route.Legs[0].Geometry);
        Assert.Equal([new(43.3380, 17.8170), new(43.3400, 17.8190)], result.Route.Legs[1].Geometry);
        Assert.Equal([4.2, 412.5, 0], result.Route.SnapDistancesMeters);
    }

    [Fact]
    public async Task Measures_how_far_a_waypoint_was_moved_when_Mapbox_does_not_say()
    {
        // The second waypoint was snapped 0.001 degrees of latitude to the south: about 111 m.
        var handler = new RecordingHandler(HttpStatusCode.OK, """
            {
              "code": "Ok",
              "waypoints": [{ "location": [17.8150, 43.3373] }, { "location": [17.8170, 43.3370] }],
              "routes": [{ "legs": [{ "distance": 10, "duration": 9, "steps": [
                { "geometry": { "type": "LineString", "coordinates": [[17.8150,43.3373],[17.8170,43.3370]] } }] }] }]
            }
            """);

        var result = await CreateProvider(handler).GetRouteAsync(ThreePlaces[..2], RouteTravelMode.Driving, default);

        Assert.Equal(0, result.Route!.SnapDistancesMeters[0], 1);
        Assert.InRange(result.Route.SnapDistancesMeters[1], 110, 112);
    }

    [Fact]
    public async Task Refuses_an_answer_that_does_not_cover_every_leg()
    {
        var result = await CreateProvider(new RecordingHandler(HttpStatusCode.OK, TwoLegs))
            .GetRouteAsync([.. ThreePlaces, new(43.35, 17.82)], RouteTravelMode.Walking, default);

        Assert.Equal(RouteFailureReason.Unavailable, result.Reason);
    }

    [Fact]
    public async Task Sends_nothing_once_the_daily_budget_is_spent()
    {
        var handler = new RecordingHandler(HttpStatusCode.OK, TwoLegs);
        var provider = CreateProvider(handler, dailyRequestLimit: 1);

        var first = await provider.GetRouteAsync(ThreePlaces, RouteTravelMode.Walking, default);
        var second = await provider.GetRouteAsync(ThreePlaces, RouteTravelMode.Walking, default);

        Assert.True(first.IsSuccess);
        Assert.Equal(RouteFailureReason.Unavailable, second.Reason);
        Assert.Equal(1, handler.Requests);
    }

    [Fact]
    public async Task Validates_waypoint_count_coordinates_profile_and_configuration_without_an_http_call()
    {
        var handler = new RecordingHandler(HttpStatusCode.OK, "{}");
        var provider = CreateProvider(handler);

        var tooFew = await provider.GetRouteAsync([new(43.8, 18.4)], RouteTravelMode.Driving, default);
        var tooMany = await provider.GetRouteAsync(Enumerable.Range(0, 26).Select(index => new RouteCoordinate(43.8, 18.4 + index * 0.001)).ToArray(), RouteTravelMode.Driving, default);
        var invalidCoordinate = await provider.GetRouteAsync([new(91, 18.4), new(43.8, 18.5)], RouteTravelMode.Driving, default);
        var invalidProfile = await provider.GetRouteAsync([new(43.8, 18.4), new(43.9, 18.5)], (RouteTravelMode)999, default);
        var missingToken = await CreateProvider(handler, null).GetRouteAsync([new(43.8, 18.4), new(43.9, 18.5)], RouteTravelMode.Driving, default);

        Assert.All([tooFew, tooMany, invalidCoordinate, invalidProfile, missingToken], result => Assert.False(result.IsSuccess));
        Assert.Equal(RouteFailureReason.Unavailable, missingToken.Reason);
        Assert.Null(handler.RequestUri);
    }

    [Theory]
    [InlineData(HttpStatusCode.UnprocessableEntity, RouteFailureReason.NotRoutable)]
    [InlineData(HttpStatusCode.NotFound, RouteFailureReason.NotRoutable)]
    [InlineData(HttpStatusCode.InternalServerError, RouteFailureReason.Unavailable)]
    [InlineData(HttpStatusCode.TooManyRequests, RouteFailureReason.Unavailable)]
    [InlineData(HttpStatusCode.Forbidden, RouteFailureReason.Unavailable)]
    public async Task Converts_http_failures_to_controlled_results(HttpStatusCode statusCode, RouteFailureReason reason)
    {
        var result = await CreateProvider(new RecordingHandler(statusCode, "{}"))
            .GetRouteAsync([new(43.8, 18.4), new(43.9, 18.5)], RouteTravelMode.Cycling, default);

        Assert.False(result.IsSuccess);
        Assert.Equal(reason, result.Reason);
        Assert.NotNull(result.Error);
    }

    [Theory]
    [InlineData("""{ "code": "NoRoute", "routes": [] }""", RouteFailureReason.NotRoutable)]
    [InlineData("""{ "code": "NoSegment", "routes": [] }""", RouteFailureReason.NotRoutable)]
    [InlineData("""{ "code": "Ok", "routes": [] }""", RouteFailureReason.NotRoutable)]
    [InlineData("""{ "code": "ProcessingError" }""", RouteFailureReason.Unavailable)]
    [InlineData("""{ "code": "Ok", "waypoints": [], "routes": [{ "legs": "none" }] }""", RouteFailureReason.Unavailable)]
    [InlineData("not-json", RouteFailureReason.Unavailable)]
    public async Task Tells_places_without_a_route_from_an_unusable_answer(string content, RouteFailureReason reason)
    {
        var result = await CreateProvider(new RecordingHandler(HttpStatusCode.OK, content))
            .GetRouteAsync([new(43.8, 18.4), new(43.9, 18.5)], RouteTravelMode.Driving, default);

        Assert.False(result.IsSuccess);
        Assert.Equal(reason, result.Reason);
    }

    [Fact]
    public async Task Distinguishes_a_timeout_from_caller_cancellation()
    {
        var timeout = await CreateProvider(new CancellationHandler())
            .GetRouteAsync([new(43.8, 18.4), new(43.9, 18.5)], RouteTravelMode.Driving, default);
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => CreateProvider(new RecordingHandler(HttpStatusCode.OK, "{}"))
            .GetRouteAsync([new(43.8, 18.4), new(43.9, 18.5)], RouteTravelMode.Driving, cancellation.Token));
        Assert.Equal(RouteFailureReason.Unavailable, timeout.Reason);
        Assert.Contains("timed out", timeout.Error, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task The_access_token_never_reaches_the_log_or_the_error()
    {
        // The address of every request carries the token, and .NET may put that address into an exception.
        HttpMessageHandler[] failures =
        [
            new RecordingHandler(HttpStatusCode.TooManyRequests, "{}"),
            new RecordingHandler(HttpStatusCode.Forbidden, """{ "message": "Not authorized: secret-token" }"""),
            new RecordingHandler(HttpStatusCode.OK, "not json"),
            new FailingHandler(request => new HttpRequestException($"Could not reach {request.RequestUri}"))
        ];
        foreach (var handler in failures)
        {
            var log = new RecordingLogger();
            var result = await CreateProvider(handler, "secret-token", logger: log)
                .GetRouteAsync([new(43.8, 18.4), new(43.9, 18.5)], RouteTravelMode.Driving, default);

            Assert.NotEmpty(log.Entries);
            Assert.DoesNotContain(log.Entries.Append(result.Error), entry => entry!.Contains("secret-token", StringComparison.Ordinal));
        }
    }

    private static MapboxDirectionsProvider CreateProvider(
        HttpMessageHandler handler, string? accessToken = "test-token", int dailyRequestLimit = 100, ILogger<MapboxDirectionsProvider>? logger = null)
    {
        var client = new HttpClient(handler) { BaseAddress = new Uri("https://api.mapbox.com/") };
        var options = Options.Create(new MapboxOptions
        {
            BaseUrl = "https://api.mapbox.com/",
            AccessToken = accessToken,
            TimeoutSeconds = 10,
            DailyRequestLimit = dailyRequestLimit
        });
        return new MapboxDirectionsProvider(new ClientFactory(client), options, new MapboxRequestBudget(TimeProvider.System, options),
            logger ?? NullLogger<MapboxDirectionsProvider>.Instance);
    }

    private sealed class ClientFactory(HttpClient client) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => client;
    }

    private sealed class RecordingHandler(HttpStatusCode statusCode, string content) : HttpMessageHandler
    {
        public Uri? RequestUri { get; private set; }
        public int Requests { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            RequestUri = request.RequestUri;
            Requests++;
            return Task.FromResult(new HttpResponseMessage(statusCode) { Content = new StringContent(content) });
        }
    }

    private sealed class FailingHandler(Func<HttpRequestMessage, Exception> failure) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) => throw failure(request);
    }

    private sealed class RecordingLogger : ILogger<MapboxDirectionsProvider>
    {
        public List<string> Entries { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            Entries.Add($"{formatter(state, exception)} {exception}");
    }

    private sealed class CancellationHandler : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            throw new OperationCanceledException();
    }
}
