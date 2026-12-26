namespace TravelPlanner.Application.DTOs;

public sealed record DestinationDetailsResponse(Guid Id, string Slug, string Name, string Region,
    string Description, string BestTimeToVisit, int SuggestedStayMinDays, int SuggestedStayMaxDays,
    IReadOnlyList<string> Tags, double? Latitude, double? Longitude, IReadOnlyList<PlaceResponse> Places,
    double? DistanceFromSarajevoKm = null, double? ElevationMeters = null, double? AverageTemperatureC = null,
    int? Population = null, string? ImageUrl = null, ImageAttributionResponse? ImageAttribution = null,
    TextAttributionResponse? DescriptionAttribution = null, string? DescriptionLanguage = null,
    string Type = "other", IReadOnlyList<string>? BestSeasons = null, string? BestTimeToVisitLanguage = null,
    IReadOnlyList<int>? BestMonths = null, int? SuggestedStayRecommendedDays = null,
    DailyBudgetResponse? DailyBudget = null, string? ImageAlt = null, AccommodationSummaryResponse? Accommodation = null);

/// <summary>Photo credit. LicenseUrl links the licence when it is known (curated photos).</summary>
public sealed record ImageAttributionResponse(string Author, string License, string Url, string? LicenseUrl = null);

/// <summary>Daily spend per person in KM (BAM), an estimate. Excludes: accommodation, transport, activities.</summary>
public sealed record DailyBudgetResponse(KmRangeResponse Total, KmRangeResponse? MealsAndDrinks, KmRangeResponse? Admissions,
    IReadOnlyList<string> Excludes);

public sealed record KmRangeResponse(decimal Min, decimal Max);
public sealed record TextAttributionResponse(string License, string Url);

public sealed record PlaceResponse(Guid Id, string Name, string Category, double Latitude, double Longitude,
    string? ImageUrl = null, ImageAttributionResponse? ImageAttribution = null, PlaceMetadataResponse? Metadata = null);
