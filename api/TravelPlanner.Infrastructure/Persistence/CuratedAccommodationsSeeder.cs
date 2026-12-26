using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using TravelPlanner.Api.Domain.Entities;

namespace TravelPlanner.Api.Infrastructure.Persistence;

/// <summary>
/// Writes SeedData/accommodations on startup, matched by key, so an edited record keeps its row and its id. A record
/// that is no longer in its file is hidden (IsActive = false), never deleted: a trip may still point to it.
/// </summary>
public sealed class CuratedAccommodationsSeeder(ApplicationDbContext context, IHostEnvironment environment, TimeProvider clock)
{
    private const long WriteLock = 72401914;

    /// <summary>Farther than this the object belongs to another destination, or its coordinates are wrong.</summary>
    private const int MaxDistanceKm = 50;

    public Task SeedAsync(CancellationToken cancellationToken) =>
        SeedAsync(CuratedAccommodations.ParseFiles(
            CuratedAccommodations.ReadFiles(Path.Combine(environment.ContentRootPath, "SeedData", CuratedAccommodations.FolderName)),
            DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime)), cancellationToken);

    public async Task SeedAsync(IReadOnlyList<CuratedAccommodation> records, CancellationToken cancellationToken)
    {
        await using var transaction = await context.Database.BeginTransactionAsync(cancellationToken);
        await context.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock({WriteLock})", cancellationToken);
        var destinations = await DestinationIdsAsync(records, cancellationToken);
        var existing = await context.Accommodations.ToListAsync(cancellationToken);
        var rows = Match(records, existing);

        await ReleaseExternalIdsAsync(rows, existing, cancellationToken);
        foreach (var hidden in existing.Except(rows.Values)) hidden.IsActive = false;
        foreach (var record in records)
        {
            if (!rows.TryGetValue(record, out var row))
            {
                row = new Accommodation { Id = Guid.NewGuid() };
                context.Accommodations.Add(row);
            }

            record.ApplyTo(row, destinations[record.Destination]);
        }

        await context.SaveChangesAsync(cancellationToken);
        await RequireNearbyAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    private async Task<Dictionary<string, Guid>> DestinationIdsAsync(IReadOnlyList<CuratedAccommodation> records, CancellationToken cancellationToken)
    {
        var slugs = records.Select(record => record.Destination).Distinct().ToArray();
        var ids = await context.Destinations.Where(destination => Enumerable.Contains(slugs, destination.Slug))
            .ToDictionaryAsync(destination => destination.Slug, destination => destination.Id, cancellationToken);
        return slugs.FirstOrDefault(slug => !ids.ContainsKey(slug)) is { } unknown
            ? throw new ValidationException($"{CuratedAccommodations.FolderName}/{unknown}.json: destinacija {unknown} ne postoji u bazi.")
            : ids;
    }

    /// <summary>The row of each record: by key, or by OSM id when the record only got a new key.</summary>
    private static Dictionary<CuratedAccommodation, Accommodation> Match(IReadOnlyList<CuratedAccommodation> records, List<Accommodation> existing)
    {
        var byKey = existing.ToDictionary(row => row.ManualKey);
        var keys = records.Select(record => record.Key).ToHashSet();
        var renamed = existing.Where(row => row.ExternalId is not null && !keys.Contains(row.ManualKey)).ToDictionary(row => row.ExternalId!);
        var rows = new Dictionary<CuratedAccommodation, Accommodation>();
        foreach (var record in records)
            if (byKey.TryGetValue(record.Key, out var row) || record.ExternalId is not null && renamed.TryGetValue(record.ExternalId, out row))
                rows[record] = row;
        return rows;
    }

    /// <summary>
    /// The unique index is checked row by row, so an OSM id is taken off its old row before another row gets it.
    /// A hidden row keeps its id unless a record in the files claims it.
    /// </summary>
    private async Task ReleaseExternalIdsAsync(Dictionary<CuratedAccommodation, Accommodation> rows, List<Accommodation> existing, CancellationToken cancellationToken)
    {
        var claimed = rows.ToDictionary(pair => pair.Value, pair => pair.Key.ExternalId);
        var inFiles = rows.Keys.Select(record => record.ExternalId).ToHashSet();
        foreach (var row in existing.Where(row => row.ExternalId is not null))
            if (claimed.TryGetValue(row, out var next) ? next != row.ExternalId : inFiles.Contains(row.ExternalId))
                row.ExternalId = null;
        await context.SaveChangesAsync(cancellationToken);
    }

    private async Task RequireNearbyAsync(CancellationToken cancellationToken)
    {
        // Without coordinates of the destination the distance is NULL, and the object passes.
        var far = await context.Database.SqlQuery<FarObject>($"""
            SELECT a."ManualKey" AS "Key", d."Slug",
                   ST_Distance(a."Location"::geography, ST_SetSRID(ST_MakePoint(d."Longitude", d."Latitude"), 4326)::geography) / 1000.0 AS "Km"
            FROM "Accommodation" AS a JOIN "Destination" AS d ON d."Id" = a."DestinationId"
            WHERE a."IsActive"
            """).Where(item => item.Km > MaxDistanceKm).OrderBy(item => item.Key).FirstOrDefaultAsync(cancellationToken);
        if (far is not null)
            throw new ValidationException($"{CuratedAccommodations.FolderName}/{far.Slug}.json: {far.Key}: location je {far.Km:0} km od destinacije, " +
                $"a dozvoljeno je do {MaxDistanceKm} km.");
    }

    private sealed record FarObject(string Key, string Slug, double? Km);
}
