using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.WebAPI.Endpoints;

/// <summary>
/// The signed-in user's trips. Another user's trip answers 404 like an unknown id, so ids cannot be probed.
/// Only the day route has a rate limit, because it spends the shared Mapbox quota. Everything else requires sign-in,
/// calls no external API, and its input is bounded by the service.
/// </summary>
public static class TripEndpoints
{
    /// <summary>The rate limit of the day route, counted per user.</summary>
    public const string RouteRateLimit = "trip-route";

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
        trips.MapPost("/{id:guid}/days/{dayNumber:int}/items", AddItemAsync);
        trips.MapPut("/{id:guid}/days/{dayNumber:int}/order", ReorderDayAsync);
        trips.MapPut("/{id:guid}/items/{itemId:guid}", UpdateItemAsync);
        trips.MapDelete("/{id:guid}/items/{itemId:guid}", RemoveItemAsync);
        trips.MapPost("/{id:guid}/items/{itemId:guid}/move", MoveItemAsync);
        trips.MapPut("/{id:guid}/nights", SetNightsAsync);
        trips.MapGet("/{id:guid}/days/{dayNumber:int}/route", GetDayRouteAsync).RequireRateLimiting(RouteRateLimit);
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

    private static async Task<IResult> AddItemAsync(
        Guid id, int dayNumber, AddItineraryItemRequest? request, ClaimsPrincipal principal, ITripService trips, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        if (request is null) return Results.BadRequest(new { message = BodyRequired });
        return await MapErrorsAsync(async () => OkOrNotFound(await trips.AddItemAsync(userId, id, dayNumber, request, cancellationToken)));
    }

    private static async Task<IResult> ReorderDayAsync(
        Guid id, int dayNumber, ReorderDayRequest? request, ClaimsPrincipal principal, ITripService trips, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        if (request is null) return Results.BadRequest(new { message = BodyRequired });
        return await MapErrorsAsync(async () => OkOrNotFound(await trips.ReorderDayAsync(userId, id, dayNumber, request, cancellationToken)));
    }

    private static async Task<IResult> UpdateItemAsync(
        Guid id, Guid itemId, UpdateItineraryItemRequest? request, ClaimsPrincipal principal, ITripService trips, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        if (request is null) return Results.BadRequest(new { message = BodyRequired });
        return await MapErrorsAsync(async () => OkOrNotFound(await trips.UpdateItemAsync(userId, id, itemId, request, cancellationToken)));
    }

    private static async Task<IResult> RemoveItemAsync(
        Guid id, Guid itemId, ClaimsPrincipal principal, ITripService trips, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        return await MapErrorsAsync(async () => OkOrNotFound(await trips.RemoveItemAsync(userId, id, itemId, cancellationToken)));
    }

    private static async Task<IResult> MoveItemAsync(
        Guid id, Guid itemId, MoveItineraryItemRequest? request, ClaimsPrincipal principal, ITripService trips, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        if (request is null) return Results.BadRequest(new { message = BodyRequired });
        return await MapErrorsAsync(async () => OkOrNotFound(await trips.MoveItemAsync(userId, id, itemId, request, cancellationToken)));
    }

    private static async Task<IResult> SetNightsAsync(
        Guid id, SetTripNightsRequest? request, ClaimsPrincipal principal, ITripService trips, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        if (request is null) return Results.BadRequest(new { message = BodyRequired });
        return await MapErrorsAsync(async () => OkOrNotFound(await trips.SetNightsAsync(userId, id, request, cancellationToken)));
    }

    private static async Task<IResult> GetDayRouteAsync(
        Guid id, int dayNumber, ClaimsPrincipal principal, HttpResponse response, ITripRouteService routes, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        // Mapbox does not allow its routes to be stored, and a browser cache would.
        response.Headers.CacheControl = "no-store";
        return await MapErrorsAsync(async () => OkOrNotFound(await routes.GetDayRouteAsync(userId, id, dayNumber, cancellationToken)));
    }

    private static IResult OkOrNotFound<T>(T? found) where T : class =>
        found is null ? Results.NotFound(new { message = TripNotFound }) : Results.Ok(found);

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
        catch (UnknownTripDayException exception)
        {
            return Results.NotFound(new { message = exception.Message, code = "day-not-found" });
        }
        catch (UnknownItineraryItemException exception)
        {
            return Results.NotFound(new { message = exception.Message, code = "item-not-found" });
        }
        catch (UnknownPlaceException exception)
        {
            return Results.NotFound(new { message = exception.Message, code = "place-not-found" });
        }
        catch (UnknownAccommodationException exception)
        {
            return Results.NotFound(new { message = exception.Message, code = "accommodation-not-found" });
        }
        catch (TripLimitReachedException exception)
        {
            return Results.Conflict(new { message = exception.Message, code = "trip-limit" });
        }
        catch (TripDestinationLimitException exception)
        {
            return Results.Conflict(new { message = exception.Message, code = "destination-limit" });
        }
        catch (ItineraryItemLimitException exception)
        {
            return Results.Conflict(new { message = exception.Message, code = "item-limit" });
        }
        catch (StaleItineraryException exception)
        {
            return Results.Conflict(new { message = exception.Message, code = "stale-itinerary" });
        }
        catch (PlannedDaysWouldBeRemovedException exception)
        {
            return Results.Conflict(new { message = exception.Message, code = "planned-days", itemCount = exception.ItemCount });
        }
    }
}
