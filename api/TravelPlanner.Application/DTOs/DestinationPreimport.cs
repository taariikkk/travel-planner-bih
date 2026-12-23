namespace TravelPlanner.Application.DTOs;

public enum DestinationPreimportStatus
{
    /// <summary>Fetched from the providers and stored (a new record or an expired one).</summary>
    Imported,
    /// <summary>Already stored within its TTL; no provider was called.</summary>
    Fresh,
    Failed
}

public sealed record DestinationPreimportItem(string Qid, DestinationPreimportStatus Status, string? Slug, string? Error);

public sealed record DestinationPreimportSummary(IReadOnlyList<DestinationPreimportItem> Items)
{
    public int Imported => Items.Count(item => item.Status == DestinationPreimportStatus.Imported);
    public int Fresh => Items.Count(item => item.Status == DestinationPreimportStatus.Fresh);
    public int Failed => Items.Count(item => item.Status == DestinationPreimportStatus.Failed);
}
