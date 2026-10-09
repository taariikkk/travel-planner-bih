using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

public interface IWeatherSnapshotRepository
{
    Task<WeatherCacheEntry?> GetAsync(
        decimal latitude,
        decimal longitude,
        string snapshotType,
        string periodKey,
        CancellationToken cancellationToken);

    Task UpsertAsync(WeatherCacheEntry entry, CancellationToken cancellationToken);
}
