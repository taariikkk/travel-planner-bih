using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;

namespace TravelPlanner.Api.Infrastructure.Persistence;

/// <summary>
/// Writes the curated destinations (SeedData/curated-destinations) on startup, matched by slug. Existing rows keep
/// their Id, Wikidata Q-id and links; a slug that is not in the database yet becomes a new curated destination.
/// A destination whose file is removed is left as it is: the seeder never deletes.
/// </summary>
public sealed class CuratedDestinationsSeeder(ApplicationDbContext context, IHostEnvironment environment)
{
    public Task SeedAsync(CancellationToken cancellationToken) =>
        SeedAsync(CuratedDestinations.ParseFiles(CuratedDestinations.ReadFiles(
            Path.Combine(environment.ContentRootPath, "SeedData", CuratedDestinations.FolderName))), cancellationToken);

    public async Task SeedAsync(IReadOnlyList<CuratedDestination> records, CancellationToken cancellationToken)
    {
        if (records.Count == 0) return;
        await using var transaction = await context.Database.BeginTransactionAsync(cancellationToken);
        var slugs = records.Select(record => record.Slug).ToArray();
        var existing = await context.Destinations.Include(destination => destination.Translations)
            .Where(destination => Enumerable.Contains(slugs, destination.Slug))
            .ToDictionaryAsync(destination => destination.Slug, cancellationToken);
        foreach (var record in records)
        {
            if (!existing.TryGetValue(record.Slug, out var destination))
            {
                destination = new();
                context.Destinations.Add(destination);
            }

            record.ApplyTo(destination);
        }

        await context.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }
}
