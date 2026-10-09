using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

public interface IWeatherProvider
{
    Task<WeatherForecastData> GetForecastAsync(
        WeatherLocation location,
        DateOnly startDate,
        int days,
        CancellationToken cancellationToken);

    Task<MonthlyClimateData> GetMonthlyClimateAsync(
        WeatherLocation location,
        int month,
        int startYear,
        int endYear,
        CancellationToken cancellationToken);
}
