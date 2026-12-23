using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

public sealed class DestinationPreimportRunnerTests
{
    [Fact]
    public async Task Imports_in_list_order_one_at_a_time_and_sorts_the_results()
    {
        var importer = new ScriptedImporter(new()
        {
            ["Q204434"] = DestinationImportResult.Success("bihac"),
            ["Q37472"] = DestinationImportResult.Fresh("kravica"),
            ["Q999"] = DestinationImportResult.Failure("Wikidata podaci nisu dostupni.")
        });

        var summary = await new DestinationPreimportRunner(importer).RunAsync(["Q204434", "Q37472", "Q999"], null, default);

        Assert.Equal(["Q204434", "Q37472", "Q999"], importer.Calls);
        Assert.Equal(1, importer.MaxConcurrent);
        Assert.Equal(
            [DestinationPreimportStatus.Imported, DestinationPreimportStatus.Fresh, DestinationPreimportStatus.Failed],
            summary.Items.Select(item => item.Status));
        Assert.Equal("bihac", summary.Items[0].Slug);
        Assert.Equal("Wikidata podaci nisu dostupni.", summary.Items[2].Error);
        Assert.Equal((1, 1, 1), (summary.Imported, summary.Fresh, summary.Failed));
    }

    [Fact]
    public async Task An_exception_for_one_entry_does_not_stop_the_others()
    {
        var importer = new ScriptedImporter(new() { ["Q2"] = DestinationImportResult.Success("drugo") }, throwFor: "Q1");
        var reported = new List<DestinationPreimportItem>();

        var summary = await new DestinationPreimportRunner(importer)
            .RunAsync(["Q1", "Q2"], new Progress(reported), default);

        Assert.Equal(DestinationPreimportStatus.Failed, summary.Items[0].Status);
        Assert.Equal("HttpRequestException: Wikidata timeout", summary.Items[0].Error);
        Assert.Equal(DestinationPreimportStatus.Imported, summary.Items[1].Status);
        Assert.Equal(summary.Items, reported);
    }

    [Fact]
    public async Task Cancellation_stops_the_run_instead_of_counting_as_a_failure()
    {
        using var cancellation = new CancellationTokenSource();
        await cancellation.CancelAsync();
        var importer = new ScriptedImporter([]);

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            new DestinationPreimportRunner(importer).RunAsync(["Q1"], null, cancellation.Token));
        Assert.Empty(importer.Calls);
    }

    // IProgress<T> from the BCL posts to a SynchronizationContext; this one records synchronously.
    private sealed class Progress(List<DestinationPreimportItem> items) : IProgress<DestinationPreimportItem>
    {
        public void Report(DestinationPreimportItem value) => items.Add(value);
    }

    private sealed class ScriptedImporter(Dictionary<string, DestinationImportResult> results, string? throwFor = null)
        : IDestinationImportService
    {
        private int running;
        public List<string> Calls { get; } = [];
        public int MaxConcurrent { get; private set; }

        public async Task<DestinationImportResult> ImportAsync(string qid, CancellationToken cancellationToken)
        {
            Calls.Add(qid);
            MaxConcurrent = Math.Max(MaxConcurrent, Interlocked.Increment(ref running));
            try
            {
                await Task.Delay(5, cancellationToken);
                if (qid == throwFor) throw new HttpRequestException("Wikidata timeout");
                return results[qid];
            }
            finally
            {
                Interlocked.Decrement(ref running);
            }
        }
    }
}
