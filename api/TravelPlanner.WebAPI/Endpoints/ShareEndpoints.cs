using System.Security.Claims;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.WebAPI.Endpoints;

/// <summary>
/// The link that shows a trip to people without an account. The owner makes, reads and turns it off; whoever has it reads
/// the trip. Nothing here writes a token to a log, and no answer may be cached: once a link is off, it has to be off.
/// </summary>
public static class ShareEndpoints
{
    public const string RateLimit = "shared-trip";

    public static IEndpointRouteBuilder MapShareEndpoints(this IEndpointRouteBuilder app)
    {
        // The owner's routes need no limit: they require sign-in, call no external API and take no input but the id.
        var share = app.MapGroup("/api/trips/{id:guid}/share").RequireAuthorization().AddEndpointFilter(NoStoreAsync);
        share.MapGet("", GetAsync);
        share.MapPut("", ShareAsync);
        share.MapDelete("", StopAsync);
        app.MapGet("/api/shared/{token}", OpenAsync).AllowAnonymous().RequireRateLimiting(RateLimit).AddEndpointFilter(NoStoreAsync);
        return app;
    }

    private static async Task<IResult> GetAsync(Guid id, ClaimsPrincipal principal, IShareService sharing, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        return await sharing.GetAsync(userId, id, cancellationToken) is not { } state ? TripNotFound()
            : state.Link is { } link ? Results.Ok(link)
            : Results.NoContent();
    }

    private static async Task<IResult> ShareAsync(Guid id, ClaimsPrincipal principal, IShareService sharing, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        return await sharing.ShareAsync(userId, id, cancellationToken) is { } link ? Results.Ok(link) : TripNotFound();
    }

    private static async Task<IResult> StopAsync(Guid id, ClaimsPrincipal principal, IShareService sharing, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        return await sharing.StopAsync(userId, id, cancellationToken) ? Results.NoContent() : TripNotFound();
    }

    // Malformed, unknown and turned off are one answer, so nobody learns that a link used to work.
    private static async Task<IResult> OpenAsync(string token, IShareService sharing, CancellationToken cancellationToken) =>
        await sharing.OpenAsync(token, cancellationToken) is { } trip ? Results.Ok(trip) : Results.NotFound(new { message = "This link does not work." });

    private static IResult TripNotFound() => Results.NotFound(new { message = "Trip was not found." });

    private static ValueTask<object?> NoStoreAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        context.HttpContext.Response.Headers.CacheControl = "no-store";
        return next(context);
    }
}
