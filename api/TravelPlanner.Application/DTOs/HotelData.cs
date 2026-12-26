using TravelPlanner.Api.Domain.Entities;

namespace TravelPlanner.Application.DTOs;

/// <summary>Where to look for a place to stay: a destination of ours, with its centre when it is known.</summary>
public sealed record HotelQuery(Guid DestinationId, double? Latitude, double? Longitude);

/// <summary>One object as a provider reports it. The price is for two people in one room, for one night, in KM.</summary>
public sealed record HotelData(
    Guid Id,
    string Name,
    AccommodationType Type,
    double Latitude,
    double Longitude,
    string Address,
    string DescriptionBs,
    string DescriptionEn,
    decimal PriceMinKm,
    decimal PriceMaxKm,
    bool PriceIsApproximate,
    DateOnly PriceCheckedOn,
    string PriceSourceUrl,
    string? ContactLink = null,
    string? Phone = null,
    double? DistanceKm = null,
    string? ExternalId = null,
    string? ImageUrl = null,
    string? ImageAuthor = null,
    string? ImageLicense = null,
    string? ImageLicenseUrl = null,
    string? ImageSourceUrl = null,
    string? ImageAltBs = null,
    string? ImageAltEn = null);
