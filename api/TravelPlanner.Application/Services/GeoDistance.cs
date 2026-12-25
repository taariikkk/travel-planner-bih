using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Services;

/// <summary>
/// Straight-line distance between two points already in memory. It only picks a travel mode and measures how far a
/// route stops from a place; distances between places in the database come from PostGIS.
/// </summary>
public static class GeoDistance
{
    private const double EarthRadiusMeters = 6_371_000;

    public static double Meters(RouteCoordinate from, RouteCoordinate to)
    {
        var latitude = double.DegreesToRadians(to.Latitude - from.Latitude);
        var longitude = double.DegreesToRadians(to.Longitude - from.Longitude);
        var chord = Math.Pow(Math.Sin(latitude / 2), 2)
            + Math.Cos(double.DegreesToRadians(from.Latitude)) * Math.Cos(double.DegreesToRadians(to.Latitude)) * Math.Pow(Math.Sin(longitude / 2), 2);
        return 2 * EarthRadiusMeters * Math.Asin(Math.Sqrt(Math.Min(1, chord)));
    }
}
