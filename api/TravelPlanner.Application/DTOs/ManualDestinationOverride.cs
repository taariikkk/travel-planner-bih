using TravelPlanner.Api.Domain.Entities;

namespace TravelPlanner.Application.DTOs;

/// <summary>
/// Editorial correction of one imported destination, keyed by its Wikidata Q-id. A null field is
/// left to the import; a set field wins over it and is recorded in ManualOverrideFields.
/// A record that is not a destination is never recommended either.
/// </summary>
public sealed record ManualDestinationOverride(
    string ExternalId,
    string? Type,
    IReadOnlyList<string>? Tags,
    bool? IsRecommendationEligible,
    bool? IsDestination = null)
{
    public void ApplyTo(Destination destination)
    {
        if (Type is not null)
            Set(destination, nameof(Destination.Type), () => destination.Type = Type);
        if (Tags is not null)
            Set(destination, nameof(Destination.Tags), () => destination.Tags = Tags.ToList());
        if (IsDestination is { } isDestination)
            Set(destination, nameof(Destination.IsDestination), () => destination.IsDestination = isDestination);
        if (IsDestination == false)
            Set(destination, nameof(Destination.IsRecommendationEligible), () => destination.IsRecommendationEligible = false);
        else if (IsRecommendationEligible is { } eligible)
            Set(destination, nameof(Destination.IsRecommendationEligible), () => destination.IsRecommendationEligible = eligible);
    }

    private static void Set(Destination destination, string field, Action apply)
    {
        apply();
        if (!destination.ManualOverrideFields.Contains(field, StringComparer.OrdinalIgnoreCase))
            destination.ManualOverrideFields.Add(field);
    }
}
