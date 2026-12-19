using Microsoft.EntityFrameworkCore;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Infrastructure.Repositories;

public sealed class DestinationNearbyRepository(ApplicationDbContext context) : IDestinationNearbyRepository
{
    public async Task<IReadOnlyList<DestinationNearbyResponse>?> GetNearbyAsync(string slug, int limit, CancellationToken cancellationToken)
    {
        var origin = await context.Destinations.AsNoTracking().Where(item => item.Slug == slug)
            .Select(item => new { item.Id, item.Latitude, item.Longitude }).SingleOrDefaultAsync(cancellationToken);
        if (origin is null) return null;
        if (origin.Latitude is not { } originLatitude || origin.Longitude is not { } originLongitude) return [];

        // Only destinations that pass the quality gate for recommendations (AGENTS.md) are offered as a next stop.
        var rows = await context.Database.SqlQuery<NearbyRow>($"""
            SELECT d."Id", d."Slug", d."Name", d."Type", d."Region", d."Latitude", d."Longitude",
                   d."ImageUrl", d."ImageAuthor", d."ImageLicense", d."ImageSourceUrl",
                   ST_Distance(ST_SetSRID(ST_MakePoint(d."Longitude", d."Latitude"), 4326)::geography,
                               ST_SetSRID(ST_MakePoint({originLongitude}, {originLatitude}), 4326)::geography) / 1000.0 AS "DistanceKm"
            FROM "Destination" AS d
            WHERE d."Id" <> {origin.Id} AND d."Latitude" IS NOT NULL AND d."Longitude" IS NOT NULL
              AND d."IsRecommendationEligible"
            ORDER BY "DistanceKm", d."Name", d."Id"
            LIMIT {limit}
            """).ToListAsync(cancellationToken);
        return rows.Select(row => row.ToResponse()).ToArray();
    }

    private sealed class NearbyRow
    {
        public Guid Id { get; init; }
        public string Slug { get; init; } = string.Empty;
        public string Name { get; init; } = string.Empty;
        public string Type { get; init; } = string.Empty;
        public string Region { get; init; } = string.Empty;
        public double Latitude { get; init; }
        public double Longitude { get; init; }
        public string? ImageUrl { get; init; }
        public string? ImageAuthor { get; init; }
        public string? ImageLicense { get; init; }
        public string? ImageSourceUrl { get; init; }
        public double DistanceKm { get; init; }

        public DestinationNearbyResponse ToResponse()
        {
            // A photo without complete attribution is never shown, so both stay null together.
            var attributed = !string.IsNullOrWhiteSpace(ImageUrl) && !string.IsNullOrWhiteSpace(ImageAuthor)
                && !string.IsNullOrWhiteSpace(ImageLicense) && !string.IsNullOrWhiteSpace(ImageSourceUrl);
            return new(Id, Slug, Name, Type, Region, Latitude, Longitude, DistanceKm,
                attributed ? ImageUrl : null, attributed ? new ImageAttributionResponse(ImageAuthor!, ImageLicense!, ImageSourceUrl!) : null);
        }
    }
}
