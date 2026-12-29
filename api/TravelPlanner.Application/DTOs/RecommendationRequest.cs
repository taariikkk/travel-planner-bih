namespace TravelPlanner.Application.DTOs;

/// <summary>
/// What to recommend by. Interests left out (null) are read from the profile; an empty list means none, so a page can ask
/// for every choice while it is being made without writing it to the profile.
/// </summary>
public sealed record RecommendationRequest(
    string BudgetTier,
    int TravelDays,
    string Season,
    string Language,
    IReadOnlyList<string>? Interests = null);
