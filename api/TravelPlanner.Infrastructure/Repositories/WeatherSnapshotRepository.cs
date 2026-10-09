using Microsoft.EntityFrameworkCore;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Infrastructure.Repositories;

public sealed class WeatherSnapshotRepository(ApplicationDbContext context) : IWeatherSnapshotRepository
{
    public Task<WeatherCacheEntry?> GetAsync(
        decimal latitude,
        decimal longitude,
        string snapshotType,
        string periodKey,
        CancellationToken cancellationToken) =>
        context.WeatherSnapshots.AsNoTracking()
            .Where(item => item.Latitude == latitude && item.Longitude == longitude
                && item.SnapshotType == snapshotType && item.PeriodKey == periodKey)
            .Select(item => new WeatherCacheEntry(item.Latitude, item.Longitude, item.SnapshotType,
                item.PeriodKey, item.FetchedAt, item.ExpiresAt, item.RawData))
            .SingleOrDefaultAsync(cancellationToken);

    public async Task UpsertAsync(WeatherCacheEntry entry, CancellationToken cancellationToken)
    {
        await context.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "WeatherSnapshot"
                ("Id", "DestinationId", "Latitude", "Longitude", "SnapshotType", "PeriodKey", "FetchedAt", "ExpiresAt", "RawData")
            VALUES
                ({Guid.NewGuid()}, NULL, {entry.Latitude}, {entry.Longitude}, {entry.SnapshotType}, {entry.PeriodKey},
                 {entry.FetchedAt}, {entry.ExpiresAt}, CAST({entry.RawData} AS jsonb))
            ON CONFLICT ("SnapshotType", "Latitude", "Longitude", "PeriodKey")
            DO UPDATE SET
                "FetchedAt" = EXCLUDED."FetchedAt",
                "ExpiresAt" = EXCLUDED."ExpiresAt",
                "RawData" = EXCLUDED."RawData"
            WHERE "WeatherSnapshot"."FetchedAt" <= EXCLUDED."FetchedAt"
            """, cancellationToken);
    }
}
