using Microsoft.EntityFrameworkCore;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Services;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Infrastructure.Repositories;

public sealed class DestinationDetailsRepository(ApplicationDbContext context) : IDestinationDetailsRepository
{
    public async Task<DestinationDetailsResponse?> GetBySlugAsync(string slug, string language, CancellationToken cancellationToken)
    {
        var destination = await context.Destinations.AsNoTracking()
            .Include(item => item.Translations)
            .SingleOrDefaultAsync(item => item.Slug == slug, cancellationToken);
        if (destination is null) return null;
        var translation = destination.Translations.FirstOrDefault(item => item.LanguageCode == language);
        var hasCoordinates = destination is { Latitude: not null, Longitude: not null };
        var placesQuery = PlaceReadModel.Query(context, destination.Id, destination.Latitude, destination.Longitude,
            validCoordinatesOnly: hasCoordinates);
        var nearest = await (hasCoordinates
                ? placesQuery.OrderBy(place => place.DistanceMeters).ThenBy(place => place.Name).ThenBy(place => place.Id)
                : placesQuery.OrderBy(place => place.Name).ThenBy(place => place.Id))
            .Take(6).ToArrayAsync(cancellationToken);
        var placeResponses = nearest.Select(place => place.ToDetailsResponse()).ToArray();
        var sarajevo = destination.Slug != "sarajevo" && destination.Latitude is not null && destination.Longitude is not null
            ? await context.Destinations.AsNoTracking().Where(item => item.Slug == "sarajevo")
                .Select(item => new { item.Latitude, item.Longitude }).SingleOrDefaultAsync(cancellationToken)
            : null;
        var distance = destination.Slug != "sarajevo" && destination.Latitude is not null && destination.Longitude is not null
            && sarajevo is { Latitude: not null, Longitude: not null }
            ? await context.Database.SqlQuery<double>(DestinationDistance.QueryKm(destination.Latitude.Value, destination.Longitude.Value, sarajevo.Latitude.Value, sarajevo.Longitude.Value)).SingleAsync(cancellationToken)
            : (double?)null;
        var usingEnglishImport = translation is null && !string.IsNullOrWhiteSpace(destination.DescriptionEn)
            && (language == "en" || string.IsNullOrWhiteSpace(destination.Description));
        var description = translation?.Description
            ?? (usingEnglishImport ? destination.DescriptionEn! : destination.Description);
        var descriptionLanguage = translation?.LanguageCode
            ?? (usingEnglishImport ? "en" : destination.DescriptionLanguage ?? "bs");
        var attribution = destination.Source.Equals("wikidata", StringComparison.OrdinalIgnoreCase) && translation is null
            ? usingEnglishImport
                ? CreateTextAttribution(destination.DescriptionEnLicense, destination.DescriptionEnSourceUrl)
                : CreateTextAttribution(destination.DescriptionLicense, destination.DescriptionSourceUrl)
            : null;
        var imageAttribution = DestinationPresentation.ImageAttribution(destination);
        return new(destination.Id, destination.Slug, destination.Name, destination.Region,
            description,
            translation?.BestTimeToVisit ?? destination.BestTimeToVisit,
            destination.SuggestedStayMinDays, destination.SuggestedStayMaxDays, destination.Tags,
            destination.Latitude, destination.Longitude, placeResponses, distance, destination.ElevationM,
            null, destination.Population, destination.ImageUrl, imageAttribution, attribution, descriptionLanguage,
            destination.Type, destination.BestSeasons,
            // An untranslated BestTimeToVisit is always Bosnian (curated seed and DestinationImportOptions defaults).
            translation?.LanguageCode ?? "bs",
            destination.BestMonths, destination.SuggestedStayRecommendedDays,
            DestinationPresentation.DailyBudget(destination),
            // Alt text belongs to a curated photo, so it is shown only with that photo's credit.
            imageAttribution is null ? null : translation?.ImageAlt,
            await AccommodationAsync(destination, cancellationToken));
    }

    /// <summary>How far another destination may be to be offered as "the nearest place to stay".</summary>
    private const double MaxNearestAccommodationKm = 50;

    private async Task<AccommodationSummaryResponse> AccommodationAsync(Destination destination, CancellationToken cancellationToken)
    {
        // One round trip, because the page is rendered on the server: the other destinations are searched only when this
        // one has nothing. Without its coordinates every distance is NULL, so nothing is near.
        var row = await context.Database.SqlQuery<AccommodationSummaryRow>($"""
            SELECT own."Count", own."FromKm", near."Slug", near."Name", near."DistanceKm"
            FROM (SELECT count(*)::int AS "Count", min(a."PriceMinKM") AS "FromKm"
                  FROM "Accommodation" AS a WHERE a."DestinationId" = {destination.Id} AND a."IsActive") AS own
            LEFT JOIN LATERAL (
                SELECT d."Slug", d."Name", d."DistanceKm"
                FROM (SELECT DISTINCT o."Slug", o."Name",
                             ST_Distance(ST_SetSRID(ST_MakePoint(o."Longitude", o."Latitude"), 4326)::geography,
                                         ST_SetSRID(ST_MakePoint({destination.Longitude}::double precision, {destination.Latitude}::double precision), 4326)::geography) / 1000.0 AS "DistanceKm"
                      FROM "Accommodation" AS a JOIN "Destination" AS o ON o."Id" = a."DestinationId"
                      WHERE own."Count" = 0 AND a."IsActive" AND o."IsDestination") AS d
                WHERE d."DistanceKm" <= {MaxNearestAccommodationKm}
                ORDER BY d."DistanceKm", d."Name" LIMIT 1) AS near ON TRUE
            """).SingleAsync(cancellationToken);
        return new(row.Count, row.FromKm,
            row is { Slug: { } slug, Name: { } name, DistanceKm: { } distance } ? new(slug, name, distance) : null);
    }

    private sealed class AccommodationSummaryRow
    {
        public int Count { get; init; }
        public decimal? FromKm { get; init; }
        public string? Slug { get; init; }
        public string? Name { get; init; }
        public double? DistanceKm { get; init; }
    }

    private static TextAttributionResponse? CreateTextAttribution(string? license, string? url) =>
        !string.IsNullOrWhiteSpace(license) && !string.IsNullOrWhiteSpace(url) ? new(license, url) : null;
}
