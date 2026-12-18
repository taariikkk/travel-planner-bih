using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Application.Services;

public sealed class DestinationSearchService(
    IDestinationSearchRepository destinations,
    IDestinationDataProvider destinationData,
    IDestinationImportService importer,
    DestinationSearchOptions options) : IDestinationSearchService
{
    internal const int ResultLimit = 12;
    internal const int FallbackThreshold = 6;

    public async Task<DestinationSearchResponse> SearchAsync(
        string? query, string? type, string? region, string language,
        CancellationToken cancellationToken)
    {
        var normalizedQuery = query?.Trim() ?? string.Empty;
        var normalizedType = NormalizeFilter(type);
        var normalizedRegion = NormalizeFilter(region);
        var local = await destinations.SearchAsync(
            normalizedQuery, normalizedType, normalizedRegion, language, ResultLimit, cancellationToken);

        var usedFallback = normalizedQuery.Length >= 2 && local.Count < FallbackThreshold;
        if (usedFallback)
        {
            var remote = await destinationData.SearchAsync(normalizedQuery, cancellationToken);
            if (remote.IsSuccess)
            {
                var candidates = remote.Destinations
                    .Where(item => Matches(item, normalizedType, normalizedRegion))
                    .DistinctBy(item => item.Qid, StringComparer.OrdinalIgnoreCase)
                    .Take(Math.Min(ResultLimit - local.Count, options.MaxFallbackImports));

                foreach (var candidate in candidates)
                    await importer.ImportAsync(candidate.Qid, cancellationToken);

                local = await destinations.SearchAsync(
                    normalizedQuery, normalizedType, normalizedRegion, language, ResultLimit, cancellationToken);
            }
        }

        var filters = await destinations.GetFiltersAsync(cancellationToken);
        return new DestinationSearchResponse(local, filters, usedFallback);
    }

    private static string? NormalizeFilter(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    // The region filter holds the stored canonical name in every interface language.
    private static bool Matches(DestinationData item, string? type, string? region)
    {
        if (type is not null && !item.Type.Equals(type, StringComparison.OrdinalIgnoreCase))
            return false;

        return region is null || item.Region?.Equals(region, StringComparison.OrdinalIgnoreCase) == true;
    }
}
