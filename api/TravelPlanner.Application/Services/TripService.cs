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
        try
        {
            return await SaveAsync(userId, tripId, cancellationToken);
        }
        catch (StaleItineraryException)
        {
            // Another request got there first. If it added this very destination, the user has what they asked for.
            var stored = await GetAsync(userId, tripId, cancellationToken);
            if (stored is null || stored.Destinations.Any(destination => destination.Id == destinationId))
                return stored;
            throw;
        }
    }

    public async Task<TripDetailsResponse?> AddItemAsync(
        Guid userId, Guid tripId, int dayNumber, AddItineraryItemRequest request, CancellationToken cancellationToken)
    {
        if (request.PlaceId is not null && request.Title is not null)
            throw new ValidationException("Send either a place or a title, not both.");
        var details = ValidateDetails(request.Title, request.StartTime, request.DurationMinutes, request.TravelMode, request.Notes);
        ValidateForKind(details, hasPlace: request.PlaceId is not null);
        ValidatePosition(request.Position);

        var trip = await trips.FindForUpdateAsync(tripId, userId, cancellationToken);
        if (trip is null)
            return null;
        EnsureFits(RequireDay(trip, dayNumber), item: null, request.Position);
        if (request.PlaceId is { } placeId && !await trips.PlaceExistsAsync(placeId, cancellationToken))
            throw new UnknownPlaceException();

        trip.AddItem(dayNumber, request.PlaceId, details, request.Position, clock.GetUtcNow());
        return await SaveAsync(userId, tripId, cancellationToken);
    }

    public async Task<TripDetailsResponse?> UpdateItemAsync(
        Guid userId, Guid tripId, Guid itemId, UpdateItineraryItemRequest request, CancellationToken cancellationToken)
    {
        var details = ValidateDetails(request.Title, request.StartTime, request.DurationMinutes, request.TravelMode, request.Notes);

        var trip = await trips.FindForUpdateAsync(tripId, userId, cancellationToken);
        if (trip is null)
            return null;
        ValidateForKind(details, hasPlace: RequireItem(trip, itemId).PlaceId is not null);

        trip.UpdateItem(itemId, details, clock.GetUtcNow());
        return await SaveAsync(userId, tripId, cancellationToken);
    }

    public async Task<TripDetailsResponse?> RemoveItemAsync(Guid userId, Guid tripId, Guid itemId, CancellationToken cancellationToken)
    {
        var trip = await trips.FindForUpdateAsync(tripId, userId, cancellationToken);
        if (trip is null)
            return null;
        RequireItem(trip, itemId);

        trip.RemoveItem(itemId, clock.GetUtcNow());
        return await SaveAsync(userId, tripId, cancellationToken);
    }

    public async Task<TripDetailsResponse?> MoveItemAsync(
        Guid userId, Guid tripId, Guid itemId, MoveItineraryItemRequest request, CancellationToken cancellationToken)
    {
        if (request.DayNumber is not { } dayNumber)
            throw new ValidationException("A day number is required.");
        ValidatePosition(request.Position);

        var trip = await trips.FindForUpdateAsync(tripId, userId, cancellationToken);
        if (trip is null)
            return null;
        var item = RequireItem(trip, itemId);
        EnsureFits(RequireDay(trip, dayNumber), item, request.Position);

        trip.MoveItem(itemId, dayNumber, request.Position, clock.GetUtcNow());
        return await SaveAsync(userId, tripId, cancellationToken);
    }

    public async Task<TripDetailsResponse?> ReorderDayAsync(
        Guid userId, Guid tripId, int dayNumber, ReorderDayRequest request, CancellationToken cancellationToken)
    {
        if (request.ItemIds is not { } itemIds)
            throw new ValidationException("Item ids are required.");
        if (itemIds.Distinct().Count() != itemIds.Count)
            throw new ValidationException("An item can appear only once in the order.");

        var trip = await trips.FindForUpdateAsync(tripId, userId, cancellationToken);
        if (trip is null)
            return null;
        if (!RequireDay(trip, dayNumber).ItineraryItems.Select(item => item.Id).ToHashSet().SetEquals(itemIds))
            throw new StaleItineraryException();

        trip.ReorderDay(dayNumber, itemIds, clock.GetUtcNow());
        return await SaveAsync(userId, tripId, cancellationToken);
    }

    public async Task<TripDetailsResponse?> SetNightsAsync(
        Guid userId, Guid tripId, SetTripNightsRequest request, CancellationToken cancellationToken)
    {
        if (request.Nights is not { Count: > 0 and <= Trip.MaxDays } requested)
            throw new ValidationException($"Name 1 to {Trip.MaxDays} nights.");
        var nights = requested
            .Select(night => new TripNight(night?.DayNumber ?? throw new ValidationException("Every night needs its day number."), night.AccommodationId))
            .ToList();
        if (nights.DistinctBy(night => night.DayNumber).Count() != nights.Count)
            throw new ValidationException("A night can be named only once.");

        var trip = await trips.FindForUpdateAsync(tripId, userId, cancellationToken);
        if (trip is null)
            return null;
        foreach (var night in nights)
            RequireDay(trip, night.DayNumber);
        if (!await trips.AccommodationsExistAsync(nights.Select(night => night.AccommodationId).OfType<Guid>().ToList(), cancellationToken))
            throw new UnknownAccommodationException();

        trip.SetNights(nights, clock.GetUtcNow());
        return await SaveAsync(userId, tripId, cancellationToken);
    }

    private async Task<TripDetailsResponse?> SaveAsync(Guid userId, Guid tripId, CancellationToken cancellationToken)
    {
        await trips.SaveChangesAsync(cancellationToken);
        return await GetAsync(userId, tripId, cancellationToken);
    }

    private static TripDay RequireDay(Trip trip, int dayNumber) => trip.FindDay(dayNumber) ?? throw new UnknownTripDayException();

    private static ItineraryItem RequireItem(Trip trip, Guid itemId) => trip.FindItem(itemId) ?? throw new UnknownItineraryItemException();

    /// <summary>Tells a full day from a position the day no longer has: the client counted items that are gone.</summary>
    private static void EnsureFits(TripDay day, ItineraryItem? item, int? position)
    {
        if (day.IsFullFor(item))
            throw new ItineraryItemLimitException();
        if (position > day.LastPositionFor(item))
            throw new StaleItineraryException();
    }

    private static void ValidatePosition(int? position)
    {
        if (position < 0)
            throw new ValidationException("A position starts at 0.");
    }

    /// <summary>Checks what holds for every item, with messages for the user; the kind of item is checked separately.</summary>
    private static ItineraryItemDetails ValidateDetails(
        string? title, TimeOnly? startTime, int? durationMinutes, string? travelMode, string? notes)
    {
        if (startTime is { } start && start.Ticks % TimeSpan.TicksPerMinute != 0)
            throw new ValidationException("A start time is in whole minutes.");
        if (durationMinutes is < ItineraryItem.MinDurationMinutes or > ItineraryItem.MaxDurationMinutes)
            throw new ValidationException(
                $"A duration is {ItineraryItem.MinDurationMinutes} to {ItineraryItem.MaxDurationMinutes} minutes.");
        if (notes?.Trim().Length > ItineraryItem.MaxNotesLength)
            throw new ValidationException($"Notes can contain at most {ItineraryItem.MaxNotesLength} characters.");

        TravelMode? mode = travelMode switch
        {
            null => null,
            TripPresentation.Walk => TravelMode.Walk,
            TripPresentation.Drive => TravelMode.Drive,
            _ => throw new ValidationException($"A travel mode is \"{TripPresentation.Walk}\" or \"{TripPresentation.Drive}\"."),
        };
        return new ItineraryItemDetails(title, startTime, durationMinutes, mode, notes);
    }

    private static void ValidateForKind(ItineraryItemDetails details, bool hasPlace)
    {
        if (hasPlace)
        {
            if (details.Title is not null)
                throw new ValidationException("An item with a place has no title of its own.");
            return;
        }
        if (string.IsNullOrWhiteSpace(details.Title))
            throw new ValidationException("A place or a title is required.");
        if (details.Title.Trim().Length > ItineraryItem.MaxTitleLength)
            throw new ValidationException($"A title can contain at most {ItineraryItem.MaxTitleLength} characters.");
        if (details.TravelMode is not null)
            throw new ValidationException("Only an item with a place has a travel mode.");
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
