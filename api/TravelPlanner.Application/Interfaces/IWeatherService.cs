using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

public interface IWeatherService
{
    Task<WeatherResponse?> GetWeatherAsync(
        double latitude,
        double longitude,
        DateOnly date,
        CancellationToken cancellationToken);
}
