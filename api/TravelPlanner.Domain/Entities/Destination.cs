namespace TravelPlanner.Api.Domain.Entities;

public sealed class Destination
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Type { get; set; } = "other";
    public string Source { get; set; } = "manual";
    public string? ExternalId { get; set; }
    public DateTimeOffset? ImportedAt { get; set; }
    public string Region { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string? DescriptionSourceUrl { get; set; }
    public string? DescriptionLicense { get; set; }
    public string? DescriptionLanguage { get; set; }
    public string? DescriptionEn { get; set; }
    public string? DescriptionEnSourceUrl { get; set; }
    public string? DescriptionEnLicense { get; set; }
    public string BestTimeToVisit { get; set; } = string.Empty;
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public double? ElevationM { get; set; }
    public int? Population { get; set; }
    public string? ImageUrl { get; set; }
    public string? ImageAuthor { get; set; }
    public string? ImageLicense { get; set; }
    public string? ImageSourceUrl { get; set; }
    public string? ImageLicenseUrl { get; set; }
    // A manual override keeps its canonical value in the normal property; importers skip fields named here.
    // This avoids parallel Manual* columns and makes partial editorial corrections safe across re-imports.
    public List<string> ManualOverrideFields { get; set; } = [];
    public string BudgetTier { get; set; } = string.Empty;
    public int SuggestedStayMinDays { get; set; }
    public int SuggestedStayMaxDays { get; set; }
    public int? SuggestedStayRecommendedDays { get; set; }
    /// <summary>Best months to visit (1 = January), set by the curated layer; empty when only seasons are known.</summary>
    public List<int> BestMonths { get; set; } = [];
    public List<string> BestSeasons { get; set; } = [];
    // Curated daily spend per person in KM (BAM), an estimate. Null when the curated layer gives no amounts.
    public decimal? DailyBudgetMinKm { get; set; }
    public decimal? DailyBudgetMaxKm { get; set; }
    public decimal? DailyMealsMinKm { get; set; }
    public decimal? DailyMealsMaxKm { get; set; }
    public decimal? DailyAdmissionsMinKm { get; set; }
    public decimal? DailyAdmissionsMaxKm { get; set; }
    /// <summary>What the daily estimate leaves out: accommodation, transport, activities.</summary>
    public List<string> DailyBudgetExcludes { get; set; } = [];
    public List<string> Tags { get; set; } = [];
    public bool IsRecommendationEligible { get; set; } = true;
    /// <summary>
    /// False for an imported record that is not a place to visit (an administrative unit, a station,
    /// an event): it stays stored for its slug, but search and the explore filters leave it out.
    /// </summary>
    public bool IsDestination { get; set; } = true;
    public List<DestinationPlace> PlaceLinks { get; set; } = [];
    public List<Accommodation> Accommodations { get; set; } = [];
    public List<WeatherSnapshot> WeatherSnapshots { get; set; } = [];
    public List<DestinationTranslation> Translations { get; set; } = [];
    public List<SavedPlace> SavedPlaces { get; set; } = [];
}
