using TravelPlanner.Application;
using TravelPlanner.Infrastructure;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.WebAPI.Commands;
using TravelPlanner.WebAPI.Endpoints;
using Microsoft.OpenApi;
using Microsoft.AspNetCore.RateLimiting;
using System.Threading.RateLimiting;

var builder = WebApplication.CreateBuilder(args);

if (builder.Environment.IsDevelopment())
{
    var envPath = Path.Combine(builder.Environment.ContentRootPath, ".env");
    if (File.Exists(envPath))
    {
        DotNetEnv.Env.NoClobber().Load(envPath);
        builder.Configuration.AddEnvironmentVariables();
        builder.Configuration.AddCommandLine(args);
    }
}

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

builder.Services.AddAuthorization();
// Unhandled exceptions become an RFC 7807 response without the exception message or stack trace.
builder.Services.AddProblemDetails();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    // Login and registration hash with Argon2id (64 MiB per call): the limit guards against
    // password guessing and against memory exhaustion from parallel requests.
    options.AddPolicy("auth", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = builder.Configuration.GetValue("RateLimiting:AuthPermitLimit", 10),
            Window = TimeSpan.FromSeconds(builder.Configuration.GetValue("RateLimiting:AuthWindowSeconds", 60)),
            QueueLimit = 0,
            AutoReplenishment = true
        }));
    options.AddPolicy("places-refresh", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 20,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
            AutoReplenishment = true
        }));
    options.AddPolicy("destination-search", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = builder.Configuration.GetValue("RateLimiting:DestinationSearchPermitLimit", 20),
            Window = TimeSpan.FromSeconds(builder.Configuration.GetValue("RateLimiting:DestinationSearchWindowSeconds", 60)),
            QueueLimit = 0,
            AutoReplenishment = true
        }));
    options.AddPolicy("destination-nearby", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = builder.Configuration.GetValue("RateLimiting:DestinationNearbyPermitLimit", 30),
            Window = TimeSpan.FromSeconds(builder.Configuration.GetValue("RateLimiting:DestinationNearbyWindowSeconds", 60)),
            QueueLimit = 0,
            AutoReplenishment = true
        }));
    options.AddPolicy("weather", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = builder.Configuration.GetValue("RateLimiting:WeatherPermitLimit", 10),
            Window = TimeSpan.FromSeconds(builder.Configuration.GetValue("RateLimiting:WeatherWindowSeconds", 60)),
            QueueLimit = 0,
            AutoReplenishment = true
        }));
    options.AddPolicy(AccommodationEndpoints.RateLimit, context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = builder.Configuration.GetValue("RateLimiting:AccommodationsPermitLimit", 60),
            Window = TimeSpan.FromSeconds(builder.Configuration.GetValue("RateLimiting:AccommodationsWindowSeconds", 60)),
            QueueLimit = 0,
            AutoReplenishment = true
        }));
    options.AddPolicy(ShareEndpoints.RateLimit, context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = builder.Configuration.GetValue("RateLimiting:SharedTripPermitLimit", 60),
            Window = TimeSpan.FromSeconds(builder.Configuration.GetValue("RateLimiting:SharedTripWindowSeconds", 60)),
            QueueLimit = 0,
            AutoReplenishment = true
        }));
    // Per user, not per address: a household or a mobile network shares one. Falls back to the address when not signed in.
    options.AddPolicy(TripEndpoints.RouteRateLimit, context => RateLimitPartition.GetFixedWindowLimiter(
        context.User.TryGetUserId(out var userId) ? userId.ToString() : context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = builder.Configuration.GetValue("RateLimiting:TripRoutePermitLimit", 30),
            Window = TimeSpan.FromSeconds(builder.Configuration.GetValue("RateLimiting:TripRouteWindowSeconds", 60)),
            QueueLimit = 0,
            AutoReplenishment = true
        }));
});
builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy
    .WithOrigins(builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? ["http://localhost:3000"])
    .AllowAnyHeader().AllowAnyMethod()));

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "Travel Planner BiH API",
        Version = "v1"
    });

    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Unesi JWT token u formatu: Bearer {token}"
    });

    options.AddSecurityRequirement(document => new OpenApiSecurityRequirement
    {
        [new OpenApiSecuritySchemeReference("Bearer", document)] = []
    });
});

var app = builder.Build();

if (!app.Environment.IsEnvironment("Testing"))
{
    await using var scope = app.Services.CreateAsyncScope();
    // First: a new curated destination must exist before its Q-id and places are attached by slug.
    await scope.ServiceProvider.GetRequiredService<CuratedDestinationsSeeder>().SeedAsync(CancellationToken.None);
    await scope.ServiceProvider.GetRequiredService<SeedWikidataIdsSeeder>()
        .SeedAsync(CancellationToken.None);
    // After the Q-ids above: the manual layer finds destinations by ExternalId.
    await scope.ServiceProvider.GetRequiredService<ManualDestinationsSeeder>().SeedAsync(CancellationToken.None);
    await scope.ServiceProvider.GetRequiredService<ManualPlacesSeeder>().SeedAsync(CancellationToken.None);
    await scope.ServiceProvider.GetRequiredService<CuratedAccommodationsSeeder>().SeedAsync(CancellationToken.None);
}

// After the seeders, so the manual layer and curated Q-ids are in place before anything is imported.
if (PreimportCommand.IsRequested(args))
{
    Environment.ExitCode = await PreimportCommand.RunAsync(app, app.Lifetime.ApplicationStopping);
    return;
}

// Configure the HTTP request pipeline. Development keeps the developer exception page.
if (!app.Environment.IsDevelopment())
    app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/swagger/v1/swagger.json", "Travel Planner BiH API v1");
        options.RoutePrefix = "swagger";
    });
}

app.UseHttpsRedirection();
app.UseCors();
app.UseAuthentication();
// After authentication: the trip-route limit counts per user.
app.UseRateLimiter();
app.UseAuthorization();
app.MapAuthEndpoints();
app.MapDestinationEndpoints();
app.MapSearchEndpoints();
app.MapSavedPlaceEndpoints();
app.MapTripEndpoints();
app.MapBudgetEndpoints();
app.MapDashboardEndpoints();
app.MapShareEndpoints();
app.MapWeatherEndpoints();
app.MapAccommodationEndpoints();

app.Run();

public partial class Program
{
}
