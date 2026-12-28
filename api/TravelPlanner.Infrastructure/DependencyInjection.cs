using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;
using TravelPlanner.Application.Interfaces;
using TravelPlanner.Application.Services;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Infrastructure.Repositories;
using TravelPlanner.Infrastructure.Security;
using TravelPlanner.Infrastructure.Providers;

namespace TravelPlanner.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("Connection string 'DefaultConnection' was not found.");

        services.AddDbContext<ApplicationDbContext>(options =>
            options.UseNpgsql(connectionString, npgsqlOptions => npgsqlOptions.UseNetTopologySuite()));

        var wikimediaOptions = configuration.GetSection(WikimediaOptions.SectionName).Get<WikimediaOptions>()
            ?? throw new InvalidOperationException("Wikimedia configuration was not found.");
        if (string.IsNullOrWhiteSpace(wikimediaOptions.UserAgent) || wikimediaOptions.TimeoutSeconds <= 0 || wikimediaOptions.RequestsPerSecond <= 0)
            throw new InvalidOperationException("Wikimedia configuration is invalid.");
        var wikidataOptions = configuration.GetSection(WikidataOptions.SectionName).Get<WikidataOptions>()
            ?? throw new InvalidOperationException("Wikidata configuration was not found.");
        if (!Uri.TryCreate(wikidataOptions.BaseUrl, UriKind.Absolute, out var wikidataBaseUri) || wikidataOptions.SearchCacheMinutes < 0)
            throw new InvalidOperationException("Wikidata configuration is invalid.");
        var searchOptions = configuration.GetSection(DestinationSearchOptions.SectionName).Get<DestinationSearchOptions>() ?? new();
        if (searchOptions.MaxFallbackImports is < 0 or > 12)
            throw new InvalidOperationException("Destination search configuration is invalid.");
        var wikipediaOptions = configuration.GetSection(WikipediaOptions.SectionName).Get<WikipediaOptions>()
            ?? throw new InvalidOperationException("Wikipedia configuration was not found.");
        var commonsOptions = configuration.GetSection(WikimediaCommonsOptions.SectionName).Get<WikimediaCommonsOptions>()
            ?? throw new InvalidOperationException("Wikimedia Commons configuration was not found.");
        var importOptions = configuration.GetSection(DestinationImportOptions.SectionName).Get<DestinationImportOptions>()
            ?? throw new InvalidOperationException("Destination import configuration was not found.");
        if (importOptions.TtlHours <= 0 || importOptions.DefaultSuggestedStayMinDays <= 0
            || importOptions.DefaultSuggestedStayMaxDays < importOptions.DefaultSuggestedStayMinDays)
            throw new InvalidOperationException("Destination import configuration is invalid.");
        var mapboxOptions = configuration.GetSection(MapboxOptions.SectionName).Get<MapboxOptions>() ?? new MapboxOptions();
        if (!Uri.TryCreate(mapboxOptions.BaseUrl, UriKind.Absolute, out var mapboxBaseUri)
            || mapboxOptions.TimeoutSeconds <= 0 || mapboxOptions.DailyRequestLimit <= 0)
            throw new InvalidOperationException("Mapbox configuration is invalid.");
        var weatherOptions = configuration.GetSection(WeatherOptions.SectionName).Get<WeatherOptions>() ?? new WeatherOptions();
        var openMeteoOptions = configuration.GetSection(OpenMeteoOptions.SectionName).Get<OpenMeteoOptions>() ?? new OpenMeteoOptions();
        ValidateWeatherOptions(weatherOptions, openMeteoOptions);
        var forecastBaseUri = new Uri(openMeteoOptions.ForecastBaseUrl, UriKind.Absolute);
        var archiveBaseUri = new Uri(openMeteoOptions.ArchiveBaseUrl, UriKind.Absolute);

        services.AddSingleton(TimeProvider.System);
        services.AddSingleton(importOptions);
        services.AddSingleton(searchOptions);
        services.AddSingleton<WikidataSearchCache>();
        services.AddSingleton(weatherOptions);
        services.AddSingleton(openMeteoOptions);
        services.Configure<WikimediaOptions>(configuration.GetSection(WikimediaOptions.SectionName));
        services.Configure<WikidataOptions>(configuration.GetSection(WikidataOptions.SectionName));
        services.Configure<WikipediaOptions>(configuration.GetSection(WikipediaOptions.SectionName));
        services.Configure<WikimediaCommonsOptions>(configuration.GetSection(WikimediaCommonsOptions.SectionName));
        services.Configure<MapboxOptions>(configuration.GetSection(MapboxOptions.SectionName));
        services.AddSingleton<IWikimediaRequestGate, WikimediaRequestGate>();
        services.AddTransient<WikimediaRateLimitHandler>();
        services.AddHttpClient(WikidataProvider.ClientName, client =>
        {
            client.BaseAddress = wikidataBaseUri;
            ConfigureWikimediaClient(client, wikimediaOptions);
        }).AddHttpMessageHandler<WikimediaRateLimitHandler>();
        services.AddHttpClient(WikipediaSummaryProvider.ClientName, client => ConfigureWikimediaClient(client, wikimediaOptions))
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { AllowAutoRedirect = false })
            .AddHttpMessageHandler<WikimediaRateLimitHandler>();
        services.AddHttpClient(WikimediaCommonsImageProvider.ClientName, client => ConfigureWikimediaClient(client, wikimediaOptions))
            .AddHttpMessageHandler<WikimediaRateLimitHandler>();
        services.AddHttpClient(MapboxDirectionsProvider.ClientName, client =>
        {
            client.BaseAddress = mapboxBaseUri;
            client.Timeout = TimeSpan.FromSeconds(mapboxOptions.TimeoutSeconds);
        });
        services.AddSingleton<IOpenMeteoRequestGate, OpenMeteoRequestGate>();
        services.AddHttpClient(OpenMeteoWeatherProvider.ForecastClientName, client =>
        {
            client.BaseAddress = forecastBaseUri;
            ConfigureOpenMeteoClient(client, openMeteoOptions);
        });
        services.AddHttpClient(OpenMeteoWeatherProvider.ArchiveClientName, client =>
        {
            client.BaseAddress = archiveBaseUri;
            ConfigureOpenMeteoClient(client, openMeteoOptions);
        });

        var placesOptions = configuration.GetSection("PlacesImport").Get<PlacesImportOptions>() ?? new();
        var overpassOptions = configuration.GetSection("Overpass").Get<OverpassOptions>() ?? new();
        ValidatePlacesOptions(placesOptions, overpassOptions);
        services.AddSingleton(placesOptions);
        services.AddSingleton(overpassOptions);
        services.AddScoped<IPlacesImportService, PlacesImportService>();
        services.AddScoped<IPlacesImportDiagnostics, PlacesImportDiagnostics>();
        services.AddScoped<IPlacesImportRepository, PlacesImportRepository>();
        services.AddScoped<IPlacesProvider, OverpassPlacesProvider>();
        services.AddScoped<IOverpassRequestGate, OverpassRequestGate>();
        services.AddScoped<ManualPlacesSeeder>();
        services.AddScoped<CuratedAccommodationsSeeder>();
        services.AddHttpClient(OverpassPlacesProvider.ClientName, client =>
        {
            client.Timeout = TimeSpan.FromSeconds(overpassOptions.HttpTimeoutSeconds);
            client.MaxResponseContentBufferSize = 5 * 1024 * 1024;
            client.DefaultRequestHeaders.UserAgent.ParseAdd(overpassOptions.UserAgent);
        }).ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { AllowAutoRedirect = false });

        var jwtOptions = configuration.GetSection(JwtOptions.SectionName).Get<JwtOptions>()
            ?? throw new InvalidOperationException("JWT configuration was not found.");
        if (string.IsNullOrWhiteSpace(jwtOptions.Key) || string.IsNullOrWhiteSpace(jwtOptions.Issuer) || string.IsNullOrWhiteSpace(jwtOptions.Audience))
            throw new InvalidOperationException("JWT key, issuer, and audience must be configured.");
        // HS256 needs at least 256 bits; a shorter key would only fail later, at the first login.
        if (Encoding.UTF8.GetByteCount(jwtOptions.Key) < JwtOptions.MinimumKeyBytes)
            throw new InvalidOperationException($"JWT key must be at least {JwtOptions.MinimumKeyBytes} bytes long.");

        services.AddSingleton(jwtOptions);
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IDestinationRepository, DestinationRepository>();
        services.AddScoped<IDestinationDetailsRepository, DestinationDetailsRepository>();
        services.AddScoped<IDestinationMapRepository, DestinationMapRepository>();
        services.AddScoped<IDestinationNearbyRepository, DestinationNearbyRepository>();
        services.AddScoped<IDestinationSearchRepository, DestinationSearchRepository>();
        services.AddScoped<ISavedPlaceRepository, SavedPlaceRepository>();
        services.AddScoped<ITripRepository, TripRepository>();
        services.AddScoped<IExpenseRepository, ExpenseRepository>();
        services.AddScoped<IShareLinkRepository, ShareLinkRepository>();
        services.AddScoped<IDestinationDataProvider, WikidataProvider>();
        services.AddScoped<IWikipediaSummaryProvider, WikipediaSummaryProvider>();
        services.AddScoped<IImageProvider, WikimediaCommonsImageProvider>();
        services.AddSingleton<MapboxRequestBudget>();
        services.AddScoped<IRoutingProvider, MapboxDirectionsProvider>();
        services.AddScoped<IHotelProvider, CuratedHotelProvider>();
        services.AddScoped<IWeatherProvider, OpenMeteoWeatherProvider>();
        services.AddScoped<IWeatherSnapshotRepository, WeatherSnapshotRepository>();
        services.AddScoped<IDestinationImportRepository, DestinationImportRepository>();
        services.AddScoped<CuratedDestinationsSeeder>();
        services.AddScoped<SeedWikidataIdsSeeder>();
        services.AddSingleton<IManualDestinationOverrides>(provider => ManualDestinations.Load(provider.GetRequiredService<IHostEnvironment>()));
        services.AddScoped<ManualDestinationsSeeder>();
        services.AddSingleton<IPasswordHasher, Argon2PasswordHasher>();
        services.AddSingleton<IJwtTokenService, JwtTokenService>();

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true, ValidIssuer = jwtOptions.Issuer,
                ValidateAudience = true, ValidAudience = jwtOptions.Audience,
                ValidateIssuerSigningKey = true, IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.Key)),
                ValidateLifetime = true, ClockSkew = TimeSpan.Zero
            });

        return services;
    }

    internal static void ValidatePlacesOptions(PlacesImportOptions placesOptions, OverpassOptions overpassOptions)
    {
        var overpassAttemptCount = string.IsNullOrWhiteSpace(overpassOptions.MirrorUrl) ? 1 : 2;
        var minimumRefreshSeconds = overpassAttemptCount * overpassOptions.HttpTimeoutSeconds
            + 2 * placesOptions.CleanupTimeoutSeconds + 1;
        if (placesOptions.RadiusMeters is <= 0 or > 50_000 || placesOptions.TtlHours <= 0 || placesOptions.FailureCooldownMinutes < 15
            || placesOptions.CleanupTimeoutSeconds <= 0 || placesOptions.RefreshTimeoutSeconds < minimumRefreshSeconds
            || placesOptions.RefreshTimeoutSeconds + 2 * placesOptions.CleanupTimeoutSeconds >= PlacesImportOptions.DestinationLeaseSeconds
            || overpassOptions.QueryTimeoutSeconds <= 0 || overpassOptions.HttpTimeoutSeconds <= overpassOptions.QueryTimeoutSeconds
            || overpassOptions.HttpTimeoutSeconds > 45 || overpassOptions.MinImportIntervalSeconds < 30 || overpassOptions.DailyAttemptLimit <= 0
            || string.IsNullOrWhiteSpace(overpassOptions.UserAgent)
            || OverpassPlacesProvider.SafeUrl(overpassOptions.PrimaryUrl) is null
            || (overpassOptions.MirrorUrl is not null && OverpassPlacesProvider.SafeUrl(overpassOptions.MirrorUrl) is null))
            throw new InvalidOperationException("Places/Overpass configuration is invalid.");
    }

    internal static void ValidateWeatherOptions(WeatherOptions weather, OpenMeteoOptions openMeteo)
    {
        if (weather.ForecastDays is <= 0 or > 7 || weather.ForecastHorizonDays is <= 0 or > 16
            || weather.ForecastDays > weather.ForecastHorizonDays || weather.ForecastTtlMinutes <= 0
            || weather.ClimateTtlDays <= 0 || weather.ClimateStartYear < 1950
            || weather.ClimateEndYear < weather.ClimateStartYear || weather.CoordinatePrecision is < 0 or > 4
            || string.IsNullOrWhiteSpace(weather.TimeZoneId)
            || !Uri.TryCreate(openMeteo.ForecastBaseUrl, UriKind.Absolute, out _)
            || !Uri.TryCreate(openMeteo.ArchiveBaseUrl, UriKind.Absolute, out _)
            || openMeteo.TimeoutSeconds <= 0 || openMeteo.MaxConcurrency is <= 0 or > 16
            || string.IsNullOrWhiteSpace(openMeteo.UserAgent))
            throw new InvalidOperationException("Weather/Open-Meteo configuration is invalid.");
        try { _ = TimeZoneInfo.FindSystemTimeZoneById(weather.TimeZoneId); }
        catch (TimeZoneNotFoundException) { throw new InvalidOperationException("Weather/Open-Meteo configuration is invalid."); }
        catch (InvalidTimeZoneException) { throw new InvalidOperationException("Weather/Open-Meteo configuration is invalid."); }
    }

    private static void ConfigureWikimediaClient(HttpClient client, WikimediaOptions options)
    {
        client.Timeout = TimeSpan.FromSeconds(options.TimeoutSeconds);
        client.DefaultRequestHeaders.UserAgent.ParseAdd(options.UserAgent);
    }

    private static void ConfigureOpenMeteoClient(HttpClient client, OpenMeteoOptions options)
    {
        client.Timeout = TimeSpan.FromSeconds(options.TimeoutSeconds);
        client.DefaultRequestHeaders.UserAgent.ParseAdd(options.UserAgent);
    }
}
