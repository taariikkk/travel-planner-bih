using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Services;

namespace TravelPlanner.WebAPI.Commands;

/// <summary>
/// `dotnet run --project TravelPlanner.WebAPI -- preimport`: imports the destinations listed in
/// SeedData/preimport-destinations.json after the seeders ran, then exits without serving HTTP.
/// </summary>
public static class PreimportCommand
{
    public const string Name = "preimport";

    public static bool IsRequested(string[] args) =>
        args.Length > 0 && string.Equals(args[0], Name, StringComparison.OrdinalIgnoreCase);

    /// <returns>The process exit code: 0 when every entry was imported or fresh, 1 otherwise.</returns>
    public static async Task<int> RunAsync(WebApplication app, CancellationToken cancellationToken)
    {
        var logger = app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("TravelPlanner.Preimport");
        var qids = PreimportDestinations.Load(Path.Combine(app.Environment.ContentRootPath, "SeedData"));
        logger.LogInformation("Preimport of {Count} destinations from {File}", qids.Count, PreimportDestinations.FileName);

        await using var scope = app.Services.CreateAsyncScope();
        var runner = scope.ServiceProvider.GetRequiredService<DestinationPreimportRunner>();
        var summary = await runner.RunAsync(qids, new LogProgress(logger), cancellationToken);

        logger.LogInformation("Preimport finished: {Imported} imported, {Fresh} fresh, {Failed} failed",
            summary.Imported, summary.Fresh, summary.Failed);
        return summary.Failed == 0 ? 0 : 1;
    }

    private sealed class LogProgress(ILogger logger) : IProgress<DestinationPreimportItem>
    {
        public void Report(DestinationPreimportItem item)
        {
            if (item.Status == DestinationPreimportStatus.Failed)
                logger.LogWarning("{Qid}: failed ({Error})", item.Qid, item.Error);
            else
                logger.LogInformation("{Qid}: {Status} as {Slug}", item.Qid, item.Status, item.Slug);
        }
    }
}
