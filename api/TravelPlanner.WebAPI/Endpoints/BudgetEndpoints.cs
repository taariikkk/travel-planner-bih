using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.WebAPI.Endpoints;

/// <summary>
/// The planned budget and the expenses of the signed-in user's trips. Another user's trip answers 404 like an unknown
/// id. There is no rate limit: every route requires sign-in, calls no external API, and its input is bounded by the
/// service. Each change answers with the whole budget of the trip.
/// </summary>
public static class BudgetEndpoints
{
    private const string BodyRequired = "A request body is required.";
    private const string TripNotFound = "Trip was not found.";

    public static IEndpointRouteBuilder MapBudgetEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/budgets", ListAsync).RequireAuthorization();

        var trip = app.MapGroup("/api/trips/{id:guid}").RequireAuthorization();
        trip.MapGet("/budget", GetAsync);
        trip.MapPut("/budget", SetPlanAsync);
        trip.MapPost("/expenses", AddExpenseAsync);
        trip.MapPut("/expenses/{expenseId:guid}", UpdateExpenseAsync);
        trip.MapDelete("/expenses/{expenseId:guid}", RemoveExpenseAsync);
        return app;
    }

    private static async Task<IResult> ListAsync(ClaimsPrincipal principal, IBudgetService budgets, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        return Results.Ok(await budgets.ListAsync(userId, cancellationToken));
    }

    private static async Task<IResult> GetAsync(Guid id, ClaimsPrincipal principal, IBudgetService budgets, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        return await AnswerAsync(() => budgets.GetAsync(userId, id, cancellationToken));
    }

    private static async Task<IResult> SetPlanAsync(
        Guid id, SetBudgetRequest? request, ClaimsPrincipal principal, IBudgetService budgets, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        if (request is null) return Results.BadRequest(new { message = BodyRequired });
        return await AnswerAsync(() => budgets.SetPlanAsync(userId, id, request, cancellationToken));
    }

    private static async Task<IResult> AddExpenseAsync(
        Guid id, ExpenseRequest? request, ClaimsPrincipal principal, IBudgetService budgets, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        if (request is null) return Results.BadRequest(new { message = BodyRequired });
        return await AnswerAsync(() => budgets.AddExpenseAsync(userId, id, request, cancellationToken));
    }

    private static async Task<IResult> UpdateExpenseAsync(
        Guid id, Guid expenseId, ExpenseRequest? request, ClaimsPrincipal principal, IBudgetService budgets, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        if (request is null) return Results.BadRequest(new { message = BodyRequired });
        return await AnswerAsync(() => budgets.UpdateExpenseAsync(userId, id, expenseId, request, cancellationToken));
    }

    private static async Task<IResult> RemoveExpenseAsync(
        Guid id, Guid expenseId, ClaimsPrincipal principal, IBudgetService budgets, CancellationToken cancellationToken)
    {
        if (!principal.TryGetUserId(out var userId)) return Results.Unauthorized();
        return await AnswerAsync(() => budgets.RemoveExpenseAsync(userId, id, expenseId, cancellationToken));
    }

    private static async Task<IResult> AnswerAsync(Func<Task<TripBudgetResponse?>> action)
    {
        try
        {
            return await action() is { } budget ? Results.Ok(budget) : Results.NotFound(new { message = TripNotFound });
        }
        catch (ValidationException exception)
        {
            return Results.BadRequest(new { message = exception.Message });
        }
        catch (UnknownExpenseException exception)
        {
            return Results.NotFound(new { message = exception.Message, code = "expense-not-found" });
        }
        catch (UnknownTripDayException exception)
        {
            return Results.NotFound(new { message = exception.Message, code = "day-not-found" });
        }
        catch (ExpenseLimitException exception)
        {
            return Results.Conflict(new { message = exception.Message, code = "expense-limit" });
        }
    }
}
