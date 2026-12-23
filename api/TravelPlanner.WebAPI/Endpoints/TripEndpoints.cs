using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.WebAPI.Endpoints;

/// <summary>
/// The signed-in user's trips. Another user's trip answers 404 like an unknown id, so ids cannot be probed.
/// No rate limit: every route requires sign-in, calls no external API, and its input is bounded by the service.
/// </summary>
public static class TripEndpoints
{
    private const string BodyRequired = "A request body is required.";
    private const string TripNotFound = "Trip was not found.";

    public static IEndpointRouteBuilder MapTripEndpoints(this IEndpointRouteBuilder app)
    {
        var trips = app.MapGroup("/api/trips").RequireAuthorization();
        trips.MapGet("/", ListAsync);
        trips.MapPost("/", CreateAsync);
        trips.MapGet("/{id:guid}", GetAsync);
        trips.MapPut("/{id:guid}", UpdateAsync);
        trips.MapDelete("/{id:guid}", DeleteAsync);
        trips.MapPost("/{id:guid}/destinations", AddDestinationAsync);
        return app;
    }

    private static async Task<IResult> ListAsync(ClaimsPrincipal principal, ITripService trips, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        return Results.Ok(await trips.ListAsync(userId, cancellationToken));
    }

    private static async Task<IResult> CreateAsync(
        CreateTripRequest? request, ClaimsPrincipal principal, ITripService trips, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        if (request is null) return Results.BadRequest(new { message = BodyRequired });
        return await MapErrorsAsync(async () =>
        {
            var details = await trips.CreateAsync(userId, request, cancellationToken);
            return Results.Created($"/api/trips/{details.Id}", details);
        });
    }

    private static async Task<IResult> GetAsync(Guid id, ClaimsPrincipal principal, ITripService trips, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        return OkOrNotFound(await trips.GetAsync(userId, id, cancellationToken));
    }

    private static async Task<IResult> UpdateAsync(
        Guid id, UpdateTripRequest? request, ClaimsPrincipal principal, ITripService trips, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        if (request is null) return Results.BadRequest(new { message = BodyRequired });
        return await MapErrorsAsync(async () => OkOrNotFound(await trips.UpdateAsync(userId, id, request, cancellationToken)));
    }

    private static async Task<IResult> DeleteAsync(Guid id, ClaimsPrincipal principal, ITripService trips, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        return await trips.DeleteAsync(userId, id, cancellationToken)
            ? Results.NoContent()
            : Results.NotFound(new { message = TripNotFound });
    }

    private static async Task<IResult> AddDestinationAsync(
        Guid id, AddTripDestinationRequest? request, ClaimsPrincipal principal, ITripService trips, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        if (request is null) return Results.BadRequest(new { message = BodyRequired });
        return await MapErrorsAsync(async () => OkOrNotFound(await trips.AddDestinationAsync(userId, id, request, cancellationToken)));
    }

    private static IResult OkOrNotFound(TripDetailsResponse? details) =>
        details is null ? Results.NotFound(new { message = TripNotFound }) : Results.Ok(details);

    private static async Task<IResult> MapErrorsAsync(Func<Task<IResult>> action)
    {
        try
        {
            return await action();
        }
        catch (ValidationException exception)
        {
            return Results.BadRequest(new { message = exception.Message });
        }
        catch (UnknownDestinationException exception)
        {
            return Results.NotFound(new { message = exception.Message, code = "destination-not-found" });
        }
        catch (TripLimitReachedException exception)
        {
            return Results.Conflict(new { message = exception.Message, code = "trip-limit" });
        }
        catch (TripDestinationLimitException exception)
        {
            return Results.Conflict(new { message = exception.Message, code = "destination-limit" });
        }
        catch (PlannedDaysWouldBeRemovedException exception)
        {
            return Results.Conflict(new { message = exception.Message, code = "planned-days", itemCount = exception.ItemCount });
        }
    }
}
