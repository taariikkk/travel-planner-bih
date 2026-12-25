namespace TravelPlanner.Application.DTOs;

public enum RouteTravelMode
{
    Driving,
    Walking,
    Cycling
}

public sealed record RouteCoordinate(double Latitude, double Longitude);

/// <summary>The way from one waypoint to the next.</summary>
public sealed record RouteLeg(double DistanceMeters, double DurationSeconds, IReadOnlyList<RouteCoordinate> Geometry);

/// <param name="Legs">One between each two neighbouring waypoints.</param>
/// <param name="SnapDistancesMeters">For each waypoint, how far it is from the nearest road or path, where the route really stops.</param>
public sealed record RouteData(IReadOnlyList<RouteLeg> Legs, IReadOnlyList<double> SnapDistancesMeters);

public enum RouteFailureReason
{
    /// <summary>No road or path connects these places.</summary>
    NotRoutable,
    /// <summary>The provider did not answer, refused, or may not be asked now. The places themselves may be fine.</summary>
    Unavailable
}

public sealed record RouteResult(bool IsSuccess, RouteData? Route, RouteFailureReason? Reason, string? Error)
{
    public static RouteResult Success(RouteData route) => new(true, route, null, null);
    public static RouteResult Failure(RouteFailureReason reason, string error) => new(false, null, reason, error);
}
