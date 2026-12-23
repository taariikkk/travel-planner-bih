namespace TravelPlanner.Application.DTOs;

/// <param name="WasFresh">True when the stored record was still within its TTL and no provider was called.</param>
public sealed record DestinationImportResult(bool IsSuccess, string? Slug, string? Error, bool WasFresh = false)
{
    public static DestinationImportResult Success(string slug) => new(true, slug, null);
    public static DestinationImportResult Fresh(string slug) => new(true, slug, null, WasFresh: true);
    public static DestinationImportResult Failure(string error) => new(false, null, error);
}
