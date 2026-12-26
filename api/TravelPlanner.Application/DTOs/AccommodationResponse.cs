namespace TravelPlanner.Application.DTOs;

/// <summary>A place to stay. DistanceKm is a straight line from the centre of the destination, null when that is unknown.</summary>
public sealed record AccommodationResponse(
    Guid Id,
    string Name,
    string Type,
    double Latitude,
    double Longitude,
    string Address,
    string DescriptionBs,
    string DescriptionEn,
    PricePerNightResponse PricePerNight,
    string? ContactLink,
    string? Phone,
    double? DistanceKm,
    string? ImageUrl = null,
    ImageAttributionResponse? ImageAttribution = null,
    string? ImageAltBs = null,
    string? ImageAltEn = null,
    string? SourceUrl = null);

/// <summary>For two people in one room, one night, in KM (BAM). SourceUrl is the page where the price was found on CheckedOn.</summary>
public sealed record PricePerNightResponse(decimal MinKm, decimal MaxKm, bool IsApproximate, DateOnly CheckedOn, string SourceUrl);

/// <summary>
/// What the destination page says before the list is loaded. Nearest is set only for a destination without accommodation
/// of its own that has a destination with some within 50 km.
/// </summary>
public sealed record AccommodationSummaryResponse(int Count, decimal? FromKm = null, NearestAccommodationResponse? Nearest = null);

public sealed record NearestAccommodationResponse(string Slug, string Name, double DistanceKm);
