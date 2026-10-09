using System.Globalization;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.WebAPI.Endpoints;

public static class WeatherEndpoints
{
    public static IEndpointRouteBuilder MapWeatherEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/weather", GetWeatherAsync)
            .AllowAnonymous()
            .RequireRateLimiting("weather");
        return app;
    }

    private static async Task<IResult> GetWeatherAsync(
        double? lat,
        double? lng,
        string? date,
        IWeatherService weather,
        CancellationToken cancellationToken)
    {
        if (lat is null || !double.IsFinite(lat.Value) || lat is < -90 or > 90
            || lng is null || !double.IsFinite(lng.Value) || lng is < -180 or > 180)
            return Results.BadRequest(new { message = "Koordinate nisu ispravne." });
        if (date is null || !DateOnly.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var requestedDate))
            return Results.BadRequest(new { message = "Datum mora biti u formatu yyyy-MM-dd." });

        var result = await weather.GetWeatherAsync(lat.Value, lng.Value, requestedDate, cancellationToken);
        return result is null
            ? Results.Problem("Vremenski podaci trenutno nisu dostupni.", statusCode: StatusCodes.Status503ServiceUnavailable)
            : Results.Ok(result);
    }
}
