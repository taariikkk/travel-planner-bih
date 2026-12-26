using Microsoft.EntityFrameworkCore;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Infrastructure.Providers;

/// <summary>The dataset from SeedData/accommodations, as the seeder wrote it. Hidden records are never offered.</summary>
public sealed class CuratedHotelProvider(ApplicationDbContext context) : IHotelProvider
{
    public async Task<IReadOnlyList<HotelData>> SearchAsync(HotelQuery query, CancellationToken cancellationToken)
    {
        // The casts give a missing centre a type; the distance is then NULL.
        var distances = context.Database.SqlQuery<Distance>($"""
            SELECT a."Id", ST_Distance(a."Location"::geography,
                ST_SetSRID(ST_MakePoint({query.Longitude}::double precision, {query.Latitude}::double precision), 4326)::geography) / 1000.0 AS "Km"
            FROM "Accommodation" AS a WHERE a."DestinationId" = {query.DestinationId}
            """);
        var rows = await context.Accommodations.AsNoTracking()
            .Where(accommodation => accommodation.DestinationId == query.DestinationId && accommodation.IsActive)
            .Join(distances, accommodation => accommodation.Id, distance => distance.Id,
                (accommodation, distance) => new { Accommodation = accommodation, distance.Km })
            .ToListAsync(cancellationToken);
        return rows.Select(row => ToData(row.Accommodation, row.Km)).ToArray();
    }

    private static HotelData ToData(Api.Domain.Entities.Accommodation item, double? distanceKm) => new(
        item.Id, item.Name, item.Type, item.Location.Y, item.Location.X, item.Address, item.DescriptionBs, item.DescriptionEn,
        item.PriceMinKM, item.PriceMaxKM, item.PriceIsApproximate, item.PriceCheckedOn, item.PriceSourceUrl,
        item.ContactLink, item.Phone, distanceKm, item.ExternalId,
        item.ImageUrl, item.ImageAuthor, item.ImageLicense, item.ImageLicenseUrl, item.ImageSourceUrl, item.ImageAltBs, item.ImageAltEn);

    private sealed class Distance
    {
        public Guid Id { get; init; }
        public double? Km { get; init; }
    }
}
