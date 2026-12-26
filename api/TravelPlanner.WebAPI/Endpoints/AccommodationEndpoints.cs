using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.WebAPI.Endpoints;

/// <summary>Curated places to stay. Public, like the rest of the destination page, and read only from our database.</summary>
public static class AccommodationEndpoints
{
    public const string RateLimit = "accommodations";

    public static IEndpointRouteBuilder MapAccommodationEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/accommodations", GetByDestinationAsync).AllowAnonymous().RequireRateLimiting(RateLimit);
        return app;
    }

    // The id is read as text, so a malformed one gets the same readable answer as a missing one.
    private static async Task<IResult> GetByDestinationAsync(
        string? destinationId, IAccommodationService accommodations, CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(destinationId, out var id))
            return Results.BadRequest(new { message = "destinationId must be the id of a destination." });
        return await accommodations.GetByDestinationAsync(id, cancellationToken) is { } found ? Results.Ok(found) : Results.NotFound();
    }
}
