namespace TravelPlanner.Application.DTOs;

/// <summary>
/// The way through one day: from last night's accommodation, over its places, to where this night is spent. Free items have no
/// location, so legs pass over them.
/// </summary>
public sealed record DayRouteResponse(int DayNumber, IReadOnlyList<RouteLegResponse> Legs);

/// <param name="FromId">A place, or the accommodation of the night before.</param>
/// <param name="ToId">A place, or the accommodation of this night.</param>
/// <param name="RequestedMode">"walk" or "drive" as the traveller chose it; null when it was left to the distance, as the way to this night's accommodation always is.</param>
/// <param name="TravelMode">The mode this leg was worked out for.</param>
/// <param name="Available">False: there is no route now, and everything below is null.</param>
/// <param name="GapMeters">Set when the route stops well short of the place.</param>
/// <param name="Geometry">[longitude, latitude] pairs, as in GeoJSON.</param>
public sealed record RouteLegResponse(
    Guid FromId, Guid ToId, string? RequestedMode, string TravelMode, bool Available,
    double? DistanceMeters, double? DurationSeconds, double? GapMeters, IReadOnlyList<double[]>? Geometry);
