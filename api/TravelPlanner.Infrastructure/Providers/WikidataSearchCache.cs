using Microsoft.Extensions.Caching.Memory;
using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Infrastructure.Providers;

/// <summary>
/// Successful Wikidata search results by query, empty ones included, so a repeated search does not
/// spend the shared Wikimedia quota again. Its own bounded cache: a size limit on the shared
/// IMemoryCache would require a size on every entry anyone else adds.
/// </summary>
public sealed class WikidataSearchCache : IDisposable
{
    internal const int MaxEntries = 1000;
    private readonly MemoryCache cache = new(new MemoryCacheOptions { SizeLimit = MaxEntries });

    public bool TryGet(string query, out DestinationDataSearchResult? result) =>
        cache.TryGetValue(Key(query), out result);

    public void Set(string query, DestinationDataSearchResult result, TimeSpan lifetime) =>
        cache.Set(Key(query), result, new MemoryCacheEntryOptions { Size = 1, AbsoluteExpirationRelativeToNow = lifetime });

    public void Dispose() => cache.Dispose();

    internal static string Key(string query) => query.Trim().ToLowerInvariant();
}
