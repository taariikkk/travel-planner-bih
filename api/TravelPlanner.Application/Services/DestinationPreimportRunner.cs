using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Application.Services;

/// <summary>
/// Imports a list of Wikidata Q-ids ahead of time, through the same on-demand import (TTL, manual
/// layer, quality control). One entry at a time, so the shared Wikimedia rate limit holds; a failed
/// entry is recorded and the run goes on.
/// </summary>
public sealed class DestinationPreimportRunner(IDestinationImportService importer)
{
    public async Task<DestinationPreimportSummary> RunAsync(
        IReadOnlyList<string> qids, IProgress<DestinationPreimportItem>? progress, CancellationToken cancellationToken)
    {
        var items = new List<DestinationPreimportItem>(qids.Count);
        foreach (var qid in qids)
        {
            cancellationToken.ThrowIfCancellationRequested();
            DestinationPreimportItem item;
            try
            {
                var result = await importer.ImportAsync(qid, cancellationToken);
                item = result switch
                {
                    { IsSuccess: false } => new(qid, DestinationPreimportStatus.Failed, null, result.Error),
                    { WasFresh: true } => new(qid, DestinationPreimportStatus.Fresh, result.Slug, null),
                    _ => new(qid, DestinationPreimportStatus.Imported, result.Slug, null)
                };
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                item = new(qid, DestinationPreimportStatus.Failed, null, $"{exception.GetType().Name}: {exception.Message}");
            }

            items.Add(item);
            progress?.Report(item);
        }

        return new DestinationPreimportSummary(items);
    }
}
