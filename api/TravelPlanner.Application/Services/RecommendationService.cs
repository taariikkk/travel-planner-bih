using System.ComponentModel.DataAnnotations;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Application.Services;

public sealed class RecommendationService(IUserRepository users, IDestinationRepository destinations) : IRecommendationService
{
    private static readonly HashSet<string> BudgetTiers = ["budget", "standard", "premium"];
    private static readonly HashSet<string> Seasons = ["spring", "summer", "autumn", "winter"];
    private static readonly HashSet<string> Languages = ["bs", "en"];

    public async Task<IReadOnlyList<DestinationRecommendationResponse>?> RecommendAsync(Guid userId, RecommendationRequest request, CancellationToken cancellationToken)
    {
        Validate(request);
        var user = await users.GetByIdAsync(userId, cancellationToken);
        if (user is null) return null;

        var language = request.Language.Trim().ToLowerInvariant();
        var interests = (request.Interests ?? user.Preferences)
            .Where(interest => !string.IsNullOrWhiteSpace(interest))
            .Select(interest => interest.Trim().ToLowerInvariant())
            .ToHashSet();
        var scored = (await destinations.GetAllWithTranslationsAsync(cancellationToken))
            .Where(destination => destination.IsRecommendationEligible)
            .Select(destination => Score(destination, interests, request))
            // Season, budget and length alone must not put a place before one that has what the traveller came for.
            .OrderByDescending(item => item.MatchingTags.Count > 0)
            .ThenByDescending(item => item.Score)
            .ThenByDescending(item => item.MatchingTags.Count)
            // A deterministic secondary order keeps equally scored results stable across requests.
            .ThenBy(item => item.Destination.Name, StringComparer.Ordinal)
            .ThenBy(item => item.Destination.Id)
            .Take(5)
            .Select(item => ToResponse(item, language))
            .ToList();

        return scored;
    }

    private static ScoredDestination Score(Destination destination, HashSet<string> interests, RecommendationRequest request)
    {
        var matchingTags = destination.Tags
            .Where(tag => !string.IsNullOrWhiteSpace(tag) && interests.Contains(tag.Trim().ToLowerInvariant()))
            .Select(tag => tag.Trim())
            .ToList();
        var score = matchingTags.Count * 4;
        var seasonMatches = destination.BestSeasons.Contains(request.Season, StringComparer.OrdinalIgnoreCase);
        if (seasonMatches) score += 3;
        var budgetMatches = string.Equals(destination.BudgetTier, request.BudgetTier, StringComparison.OrdinalIgnoreCase);
        if (budgetMatches) score += 2;
        var durationMatches = request.TravelDays >= destination.SuggestedStayMinDays && request.TravelDays <= destination.SuggestedStayMaxDays;
        if (durationMatches) score += 2;

        return new(destination, score, matchingTags, seasonMatches, budgetMatches, durationMatches);
    }

    private static DestinationRecommendationResponse ToResponse(ScoredDestination item, string language)
    {
        var destination = item.Destination;
        var translation = destination.Translations.SingleOrDefault(value => value.LanguageCode == language);
        var usingEnglishImport = translation is null && language == "en" && !string.IsNullOrWhiteSpace(destination.DescriptionEn);
        var description = translation?.Description
            ?? (usingEnglishImport ? destination.DescriptionEn : null)
            ?? destination.Description;
        var bestTime = translation?.BestTimeToVisit ?? destination.BestTimeToVisit;
        var imageAttribution = DestinationPresentation.ImageAttribution(destination);
        return new(
            destination.Id,
            destination.Slug,
            destination.Name,
            destination.Region,
            description,
            bestTime,
            destination.Tags,
            item.Score,
            new RecommendationReasonsResponse(
                item.MatchingTags,
                item.SeasonMatches,
                item.BudgetMatches,
                item.DurationMatches),
            new SuggestedStayResponse(destination.SuggestedStayMinDays, destination.SuggestedStayMaxDays),
            // Destinations imported before the default list was cleaned hold every season twice.
            destination.BestSeasons.Distinct(StringComparer.OrdinalIgnoreCase).ToArray(),
            destination.Type,
            destination.Latitude,
            destination.Longitude,
            destination.ImageUrl,
            imageAttribution,
            DescriptionAttribution(destination, translation is null, usingEnglishImport),
            destination.BestMonths,
            // Alt text belongs to a curated photo, so it is sent only with that photo's credit.
            imageAttribution is null ? null : translation?.ImageAlt);
    }

    // Imported Wikipedia text carries its licence and source; curated and translated text does not.
    private static TextAttributionResponse? DescriptionAttribution(Destination destination, bool importedText, bool usingEnglishImport)
    {
        if (!importedText || !destination.Source.Equals("wikidata", StringComparison.OrdinalIgnoreCase)) return null;
        var license = usingEnglishImport ? destination.DescriptionEnLicense : destination.DescriptionLicense;
        var url = usingEnglishImport ? destination.DescriptionEnSourceUrl : destination.DescriptionSourceUrl;
        return !string.IsNullOrWhiteSpace(license) && !string.IsNullOrWhiteSpace(url) ? new(license, url) : null;
    }

    private static void Validate(RecommendationRequest request)
    {
        if (!IsAllowed(request.BudgetTier, BudgetTiers)) throw new ValidationException("Budget tier must be budget, standard, or premium.");
        if (!IsAllowed(request.Season, Seasons)) throw new ValidationException("Season must be spring, summer, autumn, or winter.");
        if (!IsAllowed(request.Language, Languages)) throw new ValidationException("Language must be bs or en.");
        if (request.TravelDays is < 1 or > 14) throw new ValidationException("Travel days must be between 1 and 14.");
        if (request.Interests is null) return;
        // The limits of the profile, where these interests come from.
        if (request.Interests.Count > AuthService.MaxPreferences)
            throw new ValidationException($"At most {AuthService.MaxPreferences} interests are allowed.");
        if (request.Interests.Any(interest => string.IsNullOrWhiteSpace(interest) || interest.Length > AuthService.MaxPreferenceLength))
            throw new ValidationException($"Each interest must contain 1-{AuthService.MaxPreferenceLength} characters.");
    }

    private static bool IsAllowed(string? value, HashSet<string> allowedValues) =>
        !string.IsNullOrWhiteSpace(value) && allowedValues.Contains(value.Trim().ToLowerInvariant());

    private sealed record ScoredDestination(Destination Destination, int Score, List<string> MatchingTags, bool SeasonMatches, bool BudgetMatches, bool DurationMatches);
}
