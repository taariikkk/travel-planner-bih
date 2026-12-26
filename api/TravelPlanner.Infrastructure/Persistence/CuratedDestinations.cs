using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using TravelPlanner.Api.Domain.Entities;
using static TravelPlanner.Api.Infrastructure.Persistence.SeedJson;

namespace TravelPlanner.Api.Infrastructure.Persistence;

/// <summary>Daily spend per person in KM. Total is required; the parts are optional and must fit in it.</summary>
public sealed record DailyBudget(KmRange Total, KmRange? MealsAndDrinks, KmRange? Admissions, IReadOnlyList<string> Excludes);

/// <summary>
/// One curated destination, read from SeedData/curated-destinations/{slug}.json. The whole record is editorial:
/// every field it sets is recorded in ManualOverrideFields, so the Wikidata/Wikipedia refresh never replaces it.
/// The photo is the one exception: without an "image" block the import keeps supplying it.
/// </summary>
public sealed record CuratedDestination(
    string Slug,
    string Name,
    string Type,
    string Region,
    double Latitude,
    double Longitude,
    string DescriptionBs,
    string DescriptionEn,
    string? BestTimeToVisitBs,
    string? BestTimeToVisitEn,
    IReadOnlyList<int> BestMonths,
    IReadOnlyList<string> BestSeasons,
    IReadOnlyList<string> Tags,
    int MinDays,
    int MaxDays,
    int? RecommendedDays,
    string BudgetTier,
    DailyBudget? DailyBudget,
    CuratedImage? Image)
{
    private static readonly string[] EditorialFields =
    [
        nameof(Destination.Name), nameof(Destination.Type), nameof(Destination.Region),
        nameof(Destination.Latitude), nameof(Destination.Longitude),
        nameof(Destination.Description), nameof(Destination.DescriptionEn), nameof(Destination.BestTimeToVisit),
        nameof(Destination.BestMonths), nameof(Destination.BestSeasons), nameof(Destination.Tags),
        nameof(Destination.SuggestedStayMinDays), nameof(Destination.SuggestedStayMaxDays),
        nameof(Destination.SuggestedStayRecommendedDays), nameof(Destination.BudgetTier),
        nameof(Destination.IsRecommendationEligible)
    ];

    private static readonly string[] ImageFields =
    [
        nameof(Destination.ImageUrl), nameof(Destination.ImageAuthor), nameof(Destination.ImageLicense),
        nameof(Destination.ImageLicenseUrl), nameof(Destination.ImageSourceUrl)
    ];

    public void ApplyTo(Destination destination)
    {
        destination.Slug = Slug;
        destination.Name = Name;
        destination.Type = Type;
        destination.Source = "manual";
        destination.Region = Region;
        destination.Latitude = Latitude;
        destination.Longitude = Longitude;
        // Editorial text: no Wikipedia licence or source to credit.
        destination.Description = DescriptionBs;
        destination.DescriptionLanguage = "bs";
        destination.DescriptionSourceUrl = null;
        destination.DescriptionLicense = null;
        destination.DescriptionEn = DescriptionEn;
        destination.DescriptionEnSourceUrl = null;
        destination.DescriptionEnLicense = null;
        destination.BestTimeToVisit = BestTimeToVisitBs ?? string.Empty;
        destination.BestMonths = BestMonths.ToList();
        destination.BestSeasons = BestSeasons.ToList();
        destination.Tags = Tags.ToList();
        destination.SuggestedStayMinDays = MinDays;
        destination.SuggestedStayMaxDays = MaxDays;
        destination.SuggestedStayRecommendedDays = RecommendedDays;
        destination.BudgetTier = BudgetTier;
        destination.DailyBudgetMinKm = DailyBudget?.Total.Min;
        destination.DailyBudgetMaxKm = DailyBudget?.Total.Max;
        destination.DailyMealsMinKm = DailyBudget?.MealsAndDrinks?.Min;
        destination.DailyMealsMaxKm = DailyBudget?.MealsAndDrinks?.Max;
        destination.DailyAdmissionsMinKm = DailyBudget?.Admissions?.Min;
        destination.DailyAdmissionsMaxKm = DailyBudget?.Admissions?.Max;
        destination.DailyBudgetExcludes = DailyBudget?.Excludes.ToList() ?? [];
        // Curated destinations are written to be recommended; quality control applies to imports.
        destination.IsRecommendationEligible = true;
        MarkManual(destination, EditorialFields);

        if (Image is not null)
        {
            destination.ImageUrl = Image.Url;
            destination.ImageAuthor = Image.Author;
            destination.ImageLicense = Image.License;
            destination.ImageLicenseUrl = Image.LicenseUrl;
            destination.ImageSourceUrl = Image.SourceUrl;
            MarkManual(destination, ImageFields);
        }

        Translate(destination, "bs", DescriptionBs, BestTimeToVisitBs, Image?.AltBs);
        Translate(destination, "en", DescriptionEn, BestTimeToVisitEn, Image?.AltEn);
    }

    private void Translate(Destination destination, string language, string description, string? bestTime, string? alt)
    {
        var translation = destination.Translations.SingleOrDefault(item => item.LanguageCode == language);
        if (translation is null)
        {
            // No Id: EF generates it on insert (a preset key on a generated-key entity reads as an existing row).
            translation = new DestinationTranslation { DestinationId = destination.Id, LanguageCode = language };
            destination.Translations.Add(translation);
        }

        translation.Description = description;
        translation.BestTimeToVisit = bestTime ?? string.Empty;
        // Without a curated photo the photo is imported, and an imported photo has no alt text of ours.
        translation.ImageAlt = Image is null ? null : alt;
    }

    private static void MarkManual(Destination destination, IEnumerable<string> fields)
    {
        foreach (var field in fields)
            if (!destination.ManualOverrideFields.Contains(field, StringComparer.OrdinalIgnoreCase))
                destination.ManualOverrideFields.Add(field);
    }
}

/// <summary>Reads and validates SeedData/curated-destinations: one JSON object per destination, named {slug}.json.</summary>
public static class CuratedDestinations
{
    public const string FolderName = "curated-destinations";

    // The three BiH entities, as Wikidata:Regions names them (AGENTS.md: a destination's region is its entity).
    private static readonly HashSet<string> Regions = new(StringComparer.Ordinal) { "Federacija BiH", "Republika Srpska", "Brčko distrikt" };
    private static readonly HashSet<string> BudgetTiers = new(StringComparer.Ordinal) { "budget", "standard", "premium" };
    private static readonly HashSet<string> Exclusions = new(StringComparer.Ordinal) { "accommodation", "transport", "activities" };
    private static readonly string[] SeasonOrder = ["spring", "summer", "autumn", "winter"];
    private static readonly Dictionary<string, int[]> SeasonMonths = new(StringComparer.Ordinal)
    {
        ["spring"] = [3, 4, 5], ["summer"] = [6, 7, 8], ["autumn"] = [9, 10, 11], ["winter"] = [12, 1, 2]
    };

    private static readonly HashSet<string> Properties = new(StringComparer.Ordinal)
    {
        "slug", "name", "type", "region", "location", "descriptionBs", "descriptionEn", "bestTimeToVisitBs",
        "bestTimeToVisitEn", "bestMonths", "bestSeasons", "tags", "typicalStayDays", "budget", "image"
    };

    private const int MaxTextLength = 5_000, MaxTags = 20, MaxTagLength = 50, MaxStayDays = 30;

    public static IReadOnlyList<(string Name, string Json)> ReadFiles(string folder) => SeedJson.ReadFiles(folder);

    public static IReadOnlyList<CuratedDestination> ParseFiles(IEnumerable<(string Name, string Json)> files) =>
        files.Select(file => Named($"{FolderName}/{file.Name}", () =>
        {
            var record = Parse(file.Json);
            return file.Name == $"{record.Slug}.json" ? record : throw Invalid($"Fajl se mora zvati po slugu ({record.Slug}.json).");
        })).ToArray();

    private static CuratedDestination Parse(string json)
    {
        using var document = JsonDocument.Parse(json);
        var root = SeedJson.Object(document.RootElement, null, Properties);

        var slug = Text(root, "slug", 180);
        if (!SlugPattern().IsMatch(slug)) throw Invalid("Slug smije imati mala slova, brojeve i crtice.");
        var type = Text(root, "type", 16);
        if (!ManualDestinations.Types.Contains(type)) throw Invalid($"Nepoznat tip: {type}.");
        var region = Text(root, "region", 100);
        if (!Regions.Contains(region)) throw Invalid($"Regija mora biti entitet: {region}.");

        var (latitude, longitude) = Location(root);

        var bestTimeBs = OptionalText(root, "bestTimeToVisitBs", MaxShortTextLength);
        var bestTimeEn = OptionalText(root, "bestTimeToVisitEn", MaxShortTextLength);
        if ((bestTimeBs is null) != (bestTimeEn is null)) throw Invalid("bestTimeToVisitBs i bestTimeToVisitEn idu zajedno.");

        var (months, seasons) = ReadWhen(root);
        var tags = Strings(root.GetProperty("tags"), "tags");
        if (tags.Count is 0 or > MaxTags || tags.Any(tag => tag.Length > MaxTagLength)) throw Invalid("Neispravni tagovi.");

        var stay = SeedJson.Object(root.GetProperty("typicalStayDays"), "typicalStayDays", "min", "max", "recommended");
        var min = stay.GetProperty("min").GetInt32();
        var max = stay.GetProperty("max").GetInt32();
        int? recommended = stay.TryGetProperty("recommended", out var value) ? value.GetInt32() : null;
        if (min < 1 || max < min || max > MaxStayDays || recommended < min || recommended > max)
            throw Invalid("typicalStayDays: vrijedi 1 <= min <= recommended <= max <= 30.");

        var (tier, budget) = ReadBudget(root.GetProperty("budget"));
        var image = root.TryGetProperty("image", out var imageElement) ? SeedJson.Image(imageElement) : null;

        return new CuratedDestination(slug, Text(root, "name", 200), type, region, latitude, longitude,
            Text(root, "descriptionBs", MaxTextLength), Text(root, "descriptionEn", MaxTextLength), bestTimeBs, bestTimeEn,
            months, seasons, tags, min, max, recommended, tier, budget, image);
    }

    /// <summary>Best months, or explicit seasons for records without months. A season counts when two of its three months are best.</summary>
    private static (IReadOnlyList<int> Months, IReadOnlyList<string> Seasons) ReadWhen(JsonElement root)
    {
        var hasMonths = root.TryGetProperty("bestMonths", out var monthsElement);
        var hasSeasons = root.TryGetProperty("bestSeasons", out var seasonsElement);
        if (hasMonths == hasSeasons) throw Invalid("Navedi bestMonths ili bestSeasons (tačno jedno).");

        if (hasSeasons)
        {
            var seasons = Strings(seasonsElement, "bestSeasons");
            if (seasons.Count == 0 || seasons.Any(season => !SeasonMonths.ContainsKey(season))) throw Invalid("Nepoznata sezona.");
            return ([], seasons);
        }

        if (monthsElement.ValueKind != JsonValueKind.Array) throw Invalid("bestMonths mora biti niz.");
        var months = monthsElement.EnumerateArray().Select(month => month.GetInt32()).ToList();
        if (months.Count == 0 || months.Any(month => month is < 1 or > 12) || months.Distinct().Count() != months.Count)
            throw Invalid("bestMonths: različiti mjeseci od 1 do 12.");
        var derived = SeasonOrder.Where(season => SeasonMonths[season].Count(months.Contains) >= 2).ToList();
        if (derived.Count == 0) throw Invalid("bestMonths ne pokrivaju nijednu sezonu (dva od tri mjeseca).");
        return (months.Order().ToList(), derived);
    }

    private static (string Tier, DailyBudget? Budget) ReadBudget(JsonElement element)
    {
        var budget = SeedJson.Object(element, "budget", "level", "perPersonPerDayKm", "excludes");
        var tier = Text(budget, "level", 16);
        if (!BudgetTiers.Contains(tier)) throw Invalid($"Nepoznat nivo budžeta: {tier}.");

        var hasAmounts = budget.TryGetProperty("perPersonPerDayKm", out var amountsElement);
        var hasExcludes = budget.TryGetProperty("excludes", out var excludesElement);
        if (!hasAmounts)
        {
            if (hasExcludes) throw Invalid("budget.excludes ide uz perPersonPerDayKm.");
            return (tier, null);
        }

        var amounts = SeedJson.Object(amountsElement, "perPersonPerDayKm", "total", "mealsAndDrinks", "admissions");
        var total = Range(amounts.GetProperty("total"), "total");
        var meals = amounts.TryGetProperty("mealsAndDrinks", out var mealsElement) ? Range(mealsElement, "mealsAndDrinks") : null;
        var admissions = amounts.TryGetProperty("admissions", out var admissionsElement) ? Range(admissionsElement, "admissions") : null;
        // The total holds every part: it cannot start below their sum or end below their sum.
        var parts = new[] { meals, admissions }.OfType<KmRange>().ToArray();
        if (total.Min < parts.Sum(part => part.Min) || total.Max < parts.Sum(part => part.Max))
            throw Invalid("Ukupni dnevni budžet je manji od zbira stavki.");

        var excludes = hasExcludes ? Strings(excludesElement, "excludes") : [];
        if (excludes.Any(item => !Exclusions.Contains(item)))
            throw Invalid("budget.excludes: dozvoljeno je accommodation, transport, activities.");
        return (tier, new DailyBudget(total, meals, admissions, excludes));
    }
}
