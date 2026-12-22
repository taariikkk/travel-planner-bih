namespace TravelPlanner.Application.DTOs;

public sealed record DestinationRecommendationResponse(
    Guid Id,
    string Slug,
    string Name,
    string Region,
    string Description,
    string BestTimeToVisit,
    List<string> Tags,
    int Score,
    RecommendationReasonsResponse Reasons,
    string Type = "",
    double? Latitude = null,
    double? Longitude = null,
    string? ImageUrl = null,
    ImageAttributionResponse? ImageAttribution = null,
    TextAttributionResponse? DescriptionAttribution = null,
    IReadOnlyList<int>? BestMonths = null);

public sealed record RecommendationReasonsResponse(
    List<string> MatchingTags,
    bool MatchesSeason,
    bool MatchesBudget,
    bool MatchesDuration);
