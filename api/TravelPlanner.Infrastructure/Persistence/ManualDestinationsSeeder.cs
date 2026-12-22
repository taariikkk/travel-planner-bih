using Microsoft.EntityFrameworkCore;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Api.Infrastructure.Persistence;

/// <summary>
/// Applies the manual layer to destinations that are already imported. A refresh only fills gaps,
/// so a correction written after the import would otherwise never reach the stored record.
/// </summary>
public sealed class ManualDestinationsSeeder(ApplicationDbContext context, IManualDestinationOverrides overrides)
{
    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        var qids = overrides.All.Select(item => item.ExternalId).ToArray();
        if (qids.Length == 0)
            return;

        // Q-ids are stored upper case (DestinationImportService and SeedWikidataIds normalize them).
        var destinations = await context.Destinations
            .Where(destination => destination.ExternalId != null && Enumerable.Contains(qids, destination.ExternalId))
            .ToListAsync(cancellationToken);
        if (ManualDestinations.Apply(overrides, destinations) > 0)
            await context.SaveChangesAsync(cancellationToken);
    }
}
