namespace TravelPlanner.Application.DTOs;

/// <summary>The point distances are measured from. Empty for a destination without coordinates.</summary>
public sealed record DestinationCentre(double? Latitude, double? Longitude);
