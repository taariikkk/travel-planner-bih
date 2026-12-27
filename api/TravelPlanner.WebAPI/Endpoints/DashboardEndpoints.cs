using System.Security.Claims;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.WebAPI.Endpoints;

/// <summary>
/// Everything the signed-in user's dashboard shows, in one answer. There is no rate limit: it requires sign-in, reads only
/// the database and takes no input.
/// </summary>
public static class DashboardEndpoints
{
    public static IEndpointRouteBuilder MapDashboardEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/dashboard", GetAsync).RequireAuthorization();
        return app;
    }

    private static async Task<IResult> GetAsync(
        ClaimsPrincipal principal, HttpResponse response, IDashboardService dashboard, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        // Where someone will be, and when: not to be left in the cache of a shared computer.
        response.Headers.CacheControl = "no-store";
        return Results.Ok(await dashboard.GetAsync(userId, cancellationToken));
    }
}
