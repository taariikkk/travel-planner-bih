using System.ComponentModel.DataAnnotations;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Application.Services;

/// <summary>
/// Validates trip input with messages for the user, scopes every call to its owner and enforces the
/// per-user limits. The trip rules themselves (days, destinations) live in <see cref="Trip"/>.
/// </summary>
public sealed class TripService(ITripRepository trips, TimeProvider clock) : ITripService
{
    internal const int MaxTripsPerUser = 50;
    internal static readonly DateOnly MinStartDate = new(2000, 1, 1);

    public async Task<IReadOnlyList<TripSummaryResponse>> ListAsync(Guid userId, CancellationToken cancellationToken) =>
        (await trips.ListForUserAsync(userId, cancellationToken)).Select(TripPresentation.ToSummary).ToList();

    public async Task<TripDetailsResponse?> GetAsync(Guid userId, Guid tripId, CancellationToken cancellationToken) =>
        await trips.GetDetailsAsync(tripId, userId, cancellationToken) is { } trip ? TripPresentation.ToDetails(trip) : null;

    public async Task<TripDetailsResponse> CreateAsync(Guid userId, CreateTripRequest request, CancellationToken cancellationToken)
    {
        var destinationIds = request.DestinationIds ?? [];
        var title = Validate(request.Title, request.StartDate, request.DayCount, request.Travelers, destinationIds);
        // A soft limit: two concurrent requests may both pass the count (accepted in the design).
        if (await trips.CountForUserAsync(userId, cancellationToken) >= MaxTripsPerUser)
            throw new TripLimitReachedException();
        await EnsurePlannableAsync(destinationIds, cancellationToken);

        var trip = Trip.Plan(userId, title, request.StartDate, request.DayCount, request.Travelers, destinationIds, clock.GetUtcNow());
        await trips.AddAsync(trip, cancellationToken);
        return await GetAsync(userId, trip.Id, cancellationToken)
            ?? throw new InvalidOperationException("A trip that was just created could not be read back.");
    }

    public async Task<TripDetailsResponse?> UpdateAsync(Guid userId, Guid tripId, UpdateTripRequest request, CancellationToken cancellationToken)
    {
        if (request.DestinationIds is not { } destinationIds)
            throw new ValidationException("Destination ids are required; send an empty list to remove all destinations.");
        var title = Validate(request.Title, request.StartDate, request.DayCount, request.Travelers, destinationIds);

        var trip = await trips.FindForUpdateAsync(tripId, userId, cancellationToken);
        if (trip is null)
            return null;
        // Destinations already on the trip stay valid even if they were reclassified since they were added.
        await EnsurePlannableAsync(destinationIds.Where(id => trip.Destinations.All(link => link.DestinationId != id)).ToList(), cancellationToken);
        var plannedItems = trip.PlannedItemsBeyond(request.DayCount);
        if (plannedItems > 0 && !request.RemovePlannedDays)
            throw new PlannedDaysWouldBeRemovedException(plannedItems);

        var now = clock.GetUtcNow();
        trip.UpdateDetails(title, request.Travelers, now);
        trip.Reschedule(request.StartDate, request.DayCount, request.RemovePlannedDays, now);
        trip.SetDestinations(destinationIds, now);
        await trips.SaveChangesAsync(cancellationToken);
        return await GetAsync(userId, tripId, cancellationToken);
    }

    public Task<bool> DeleteAsync(Guid userId, Guid tripId, CancellationToken cancellationToken) =>
        trips.DeleteAsync(tripId, userId, cancellationToken);

    public async Task<TripDetailsResponse?> AddDestinationAsync(
        Guid userId, Guid tripId, AddTripDestinationRequest request, CancellationToken cancellationToken)
    {
        if (request.DestinationId is not { } destinationId)
            throw new ValidationException("A destination id is required.");

        var trip = await trips.FindForUpdateAsync(tripId, userId, cancellationToken);
        if (trip is null)
            return null;
        if (trip.Destinations.Any(link => link.DestinationId == destinationId))
            return await GetAsync(userId, tripId, cancellationToken);
        await EnsurePlannableAsync([destinationId], cancellationToken);
        if (trip.Destinations.Count >= Trip.MaxDestinations)
            throw new TripDestinationLimitException();

        trip.AddDestination(destinationId, clock.GetUtcNow());
        await trips.SaveChangesAsync(cancellationToken);
        return await GetAsync(userId, tripId, cancellationToken);
    }

    /// <summary>Checks the input the way <see cref="Trip"/> guards it, with messages for the user; returns the trimmed title.</summary>
    private string Validate(string? title, DateOnly? startDate, int dayCount, int travelers, IReadOnlyList<Guid> destinationIds)
    {
        var trimmedTitle = title?.Trim();
        if (string.IsNullOrEmpty(trimmedTitle))
            throw new ValidationException("A trip title is required.");
        if (trimmedTitle.Length > Trip.MaxTitleLength)
            throw new ValidationException($"A trip title can contain at most {Trip.MaxTitleLength} characters.");
        if (dayCount is < 1 or > Trip.MaxDays)
            throw new ValidationException($"A trip has 1 to {Trip.MaxDays} days.");
        if (travelers is < 1 or > Trip.MaxTravelers)
            throw new ValidationException($"A trip has 1 to {Trip.MaxTravelers} travelers.");

        var maxStartDate = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime).AddYears(5);
        if (startDate is { } start && (start < MinStartDate || start > maxStartDate))
            throw new ValidationException($"The start date must be between {MinStartDate:yyyy-MM-dd} and {maxStartDate:yyyy-MM-dd}.");

        if (destinationIds.Count > Trip.MaxDestinations)
            throw new ValidationException($"A trip can have at most {Trip.MaxDestinations} destinations.");
        if (destinationIds.Distinct().Count() != destinationIds.Count)
            throw new ValidationException("A destination can appear only once on a trip.");
        return trimmedTitle;
    }

    private async Task EnsurePlannableAsync(IReadOnlyList<Guid> destinationIds, CancellationToken cancellationToken)
    {
        if (destinationIds.Count == 0)
            return;
        var plannable = await trips.FindPlannableDestinationIdsAsync(destinationIds, cancellationToken);
        if (destinationIds.Any(id => !plannable.Contains(id)))
            throw new UnknownDestinationException();
    }
}
