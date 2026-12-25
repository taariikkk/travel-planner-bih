using System.Globalization;
using System.Net;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using TravelPlanner.Application.Services;

namespace TravelPlanner.Infrastructure.Providers;

public sealed class MapboxDirectionsProvider(
    IHttpClientFactory httpClientFactory, IOptions<MapboxOptions> options, MapboxRequestBudget budget,
    ILogger<MapboxDirectionsProvider> logger) : IRoutingProvider
{
    public const string ClientName = "MapboxDirections";

    public async Task<RouteResult> GetRouteAsync(
        IReadOnlyList<RouteCoordinate> waypoints,
        RouteTravelMode travelMode,
        CancellationToken cancellationToken)
    {
        if (waypoints.Count is < 2 or > 25)
            return Unavailable("A route requires between 2 and 25 waypoints.");
        if (waypoints.Any(waypoint => !IsValid(waypoint)))
            return Unavailable("Route coordinates are invalid.");
        if (string.IsNullOrWhiteSpace(options.Value.AccessToken))
            return Unavailable("Mapbox routing is not configured.");

        var profile = travelMode switch
        {
            RouteTravelMode.Driving => "driving",
            RouteTravelMode.Walking => "walking",
            RouteTravelMode.Cycling => "cycling",
            _ => null
        };
        if (profile is null) return Unavailable("The routing profile is not supported.");
        if (!budget.TrySpend()) return Unavailable("The daily Mapbox request budget is spent.");

        var coordinates = string.Join(';', waypoints.Select(waypoint => string.Create(
            CultureInfo.InvariantCulture, $"{waypoint.Longitude},{waypoint.Latitude}")));
        var token = Uri.EscapeDataString(options.Value.AccessToken.Trim());
        // A leg has no geometry of its own, only its steps do. Every waypoint is a visit, so the way on may turn back.
        var requestUri = $"directions/v5/mapbox/{profile}/{coordinates}?alternatives=false&continue_straight=false&geometries=geojson&overview=false&steps=true&access_token={token}";

        try
        {
            using var response = await httpClientFactory.CreateClient(ClientName).GetAsync(requestUri, cancellationToken);
            if (response.StatusCode is HttpStatusCode.UnprocessableEntity or HttpStatusCode.NotFound)
                return NotRoutable();
            if (!response.IsSuccessStatusCode)
                return Unavailable($"Mapbox routing is currently unavailable (HTTP {(int)response.StatusCode}).");

            using var document = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(cancellationToken), cancellationToken: cancellationToken);
            var root = document.RootElement;
            var code = root.GetProperty("code").GetString();
            if (code is "NoRoute" or "NoSegment") return NotRoutable();
            if (code != "Ok") return Unavailable("Mapbox routing returned an invalid response.");
            var routes = root.GetProperty("routes");
            if (routes.GetArrayLength() == 0) return NotRoutable();

            var legs = routes[0].GetProperty("legs").EnumerateArray().Select(ReadLeg).ToArray();
            var snapped = root.GetProperty("waypoints").EnumerateArray().Select((waypoint, index) => SnapDistance(waypoint, waypoints[index])).ToArray();
            return legs.Length == waypoints.Count - 1 && snapped.Length == waypoints.Count
                ? RouteResult.Success(new RouteData(legs, snapped))
                : Unavailable("Mapbox returned a route that does not match the waypoints.");
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return Unavailable("Mapbox routing request timed out.");
        }
        catch (Exception exception) when (exception is HttpRequestException or JsonException or InvalidOperationException
            or KeyNotFoundException or IndexOutOfRangeException)
        {
            return Unavailable("Mapbox routing returned an invalid response.");
        }
    }

    private static RouteResult NotRoutable() =>
        RouteResult.Failure(RouteFailureReason.NotRoutable, "Mapbox could not calculate a route for the supplied waypoints.");

    /// <summary>The traveller only sees that there is no route, so the cause goes to the log. It never holds the URL, which has the token.</summary>
    private RouteResult Unavailable(string error)
    {
        logger.LogWarning("No route: {Error}", error);
        return RouteResult.Failure(RouteFailureReason.Unavailable, error);
    }

    /// <summary>Joins the steps of a leg into one line; each starts where the last one ended, and the last is a single repeated point.</summary>
    private static RouteLeg ReadLeg(JsonElement leg)
    {
        var line = new List<RouteCoordinate>();
        foreach (var step in leg.GetProperty("steps").EnumerateArray())
            foreach (var point in step.GetProperty("geometry").GetProperty("coordinates").EnumerateArray())
            {
                var coordinate = ReadPoint(point);
                if (line.Count == 0 || line[^1] != coordinate) line.Add(coordinate);
            }
        return new RouteLeg(leg.GetProperty("distance").GetDouble(), leg.GetProperty("duration").GetDouble(), line);
    }

    /// <summary>Mapbox leaves the distance out at times, but always says where it moved the waypoint.</summary>
    private static double SnapDistance(JsonElement waypoint, RouteCoordinate asked) =>
        waypoint.TryGetProperty("distance", out var distance) && distance.ValueKind == JsonValueKind.Number
            ? distance.GetDouble()
            : GeoDistance.Meters(asked, ReadPoint(waypoint.GetProperty("location")));

    private static RouteCoordinate ReadPoint(JsonElement point) => new(point[1].GetDouble(), point[0].GetDouble());

    private static bool IsValid(RouteCoordinate coordinate) =>
        double.IsFinite(coordinate.Latitude) && coordinate.Latitude is >= -90 and <= 90
        && double.IsFinite(coordinate.Longitude) && coordinate.Longitude is >= -180 and <= 180;
}
