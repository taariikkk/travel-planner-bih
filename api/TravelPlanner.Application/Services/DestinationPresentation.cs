using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Services;

/// <summary>Shared rules for how a destination is shown, so details, search and recommendations agree.</summary>
public static class DestinationPresentation
{
    /// <summary>A photo is shown only with its full credit (author, licence, source); the licence URL is optional.</summary>
    public static ImageAttributionResponse? ImageAttribution(Destination destination) =>
        ImageAttribution(destination.ImageUrl, destination.ImageAuthor, destination.ImageLicense, destination.ImageSourceUrl, destination.ImageLicenseUrl);

    public static ImageAttributionResponse? ImageAttribution(string? url, string? author, string? license, string? sourceUrl, string? licenseUrl) =>
        !string.IsNullOrWhiteSpace(url) && !string.IsNullOrWhiteSpace(author)
        && !string.IsNullOrWhiteSpace(license) && !string.IsNullOrWhiteSpace(sourceUrl)
            ? new ImageAttributionResponse(author, license, sourceUrl, string.IsNullOrWhiteSpace(licenseUrl) ? null : licenseUrl)
            : null;

    /// <summary>The curated daily spend per person in KM, or null when the destination has no amounts.</summary>
    public static DailyBudgetResponse? DailyBudget(Destination destination) =>
        destination is { DailyBudgetMinKm: { } min, DailyBudgetMaxKm: { } max }
            ? new DailyBudgetResponse(new KmRangeResponse(min, max),
                Range(destination.DailyMealsMinKm, destination.DailyMealsMaxKm),
                Range(destination.DailyAdmissionsMinKm, destination.DailyAdmissionsMaxKm),
                destination.DailyBudgetExcludes)
            : null;

    private static KmRangeResponse? Range(decimal? min, decimal? max) =>
        min is { } low && max is { } high ? new KmRangeResponse(low, high) : null;
}
