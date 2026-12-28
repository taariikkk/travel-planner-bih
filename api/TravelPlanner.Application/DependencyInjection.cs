using Microsoft.Extensions.DependencyInjection;
using TravelPlanner.Application.Interfaces;
using TravelPlanner.Application.Services;
namespace TravelPlanner.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IRecommendationService, RecommendationService>();
        services.AddScoped<IDestinationImportService, DestinationImportService>();
        services.AddScoped<DestinationPreimportRunner>();
        services.AddScoped<IDestinationSearchService, DestinationSearchService>();
        services.AddScoped<IWeatherService, WeatherService>();
        services.AddScoped<ITripService, TripService>();
        services.AddScoped<ITripRouteService, TripRouteService>();
        services.AddScoped<IBudgetService, BudgetService>();
        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<IShareService, ShareService>();
        services.AddScoped<IAccommodationService, AccommodationService>();
        return services;
    }
}
