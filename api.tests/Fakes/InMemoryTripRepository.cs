using NetTopologySuite.Geometries;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Api.Tests.Fakes;

/// <summary>
/// Keeps trips in memory with the same ownership and IsDestination rules as TripRepository. Reads attach
/// <see cref="TripDestination.Destination"/>, <see cref="ItineraryItem.Place"/> and <see cref="TripDay.Accommodation"/> from
/// <see cref="Destinations"/>, <see cref="Places"/> and <see cref="Accommodations"/>, as the real Include does.
/// </summary>
internal sealed class InMemoryTripRepository : ITripRepository
{
    private readonly List<Trip> trips = [];

    public Dictionary<Guid, Destination> Destinations { get; } = [];

    public Dictionary<Guid, Place> Places { get; } = [];

    public Dictionary<Guid, Accommodation> Accommodations { get; } = [];

    /// <summary>Inserts plus SaveChangesAsync calls, so tests can tell a no-op from a write.</summary>
    public int Writes { get; private set; }

    /// <summary>
    /// Makes the next save come second: this leaves the store as the other request did, and the save throws as
    /// TripRepository's does.
    /// </summary>
    public Action? NextSaveLosesTo { get; set; }

    /// <summary>Runs just after the next list is read, as another request would between two reads of one answer.</summary>
    public Action? AfterNextList { get; set; }

    /// <summary>Adds an accommodation that a night can point to and returns its id.</summary>
    public Guid AddAccommodation(string name, double latitude = 43.8593, double longitude = 18.4297, bool isActive = true)
    {
        var accommodation = new Accommodation
        {
            Id = Guid.NewGuid(), Name = name, Type = AccommodationType.Hotel, IsActive = isActive,
            Location = new Point(longitude, latitude) { SRID = 4326 },
        };
        Accommodations[accommodation.Id] = accommodation;
        return accommodation.Id;
    }

    /// <summary>The stored trip, for tests that arrange its state directly.</summary>
    public Trip Stored(Guid tripId) => trips.Single(trip => trip.Id == tripId);

    public bool Has(Guid tripId) => trips.Any(trip => trip.Id == tripId);

    public Task<IReadOnlyList<Trip>> ListForUserAsync(Guid userId, CancellationToken cancellationToken)
    {
        var owned = trips
            .Where(trip => trip.UserId == userId)
            .OrderByDescending(trip => trip.UpdatedAt)
            .Select(WithDestinations)
            .ToList();
        var otherRequest = AfterNextList;
        AfterNextList = null;
        otherRequest?.Invoke();
        return Task.FromResult<IReadOnlyList<Trip>>(owned);
    }

    public Task<Trip?> GetDetailsAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult(Owned(tripId, userId) is { } trip ? WithPlaces(WithDestinations(trip)) : null);

    public Task<Trip?> FindForUpdateAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult(Owned(tripId, userId));

    public Task<int> CountForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult(trips.Count(trip => trip.UserId == userId));

    public Task<IReadOnlySet<Guid>> FindPlannableDestinationIdsAsync(IReadOnlyCollection<Guid> destinationIds, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlySet<Guid>>(destinationIds
            .Where(id => Destinations.TryGetValue(id, out var destination) && destination.IsDestination)
            .ToHashSet());

    public Task<bool> PlaceExistsAsync(Guid placeId, CancellationToken cancellationToken) =>
        Task.FromResult(Places.ContainsKey(placeId));

    public Task<bool> AccommodationsExistAsync(IReadOnlyCollection<Guid> accommodationIds, CancellationToken cancellationToken) =>
        Task.FromResult(accommodationIds.All(Accommodations.ContainsKey));

    public Task AddAsync(Trip trip, CancellationToken cancellationToken)
    {
        trips.Add(trip);
        Writes++;
        return Task.CompletedTask;
    }

    public Task<bool> DeleteAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult(Owned(tripId, userId) is { } trip && trips.Remove(trip));

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        if (NextSaveLosesTo is { } otherRequest)
        {
            NextSaveLosesTo = null;
            otherRequest();
            throw new StaleItineraryException();
        }
        Writes++;
        return Task.CompletedTask;
    }

    private Trip? Owned(Guid tripId, Guid userId) =>
        trips.SingleOrDefault(trip => trip.Id == tripId && trip.UserId == userId);

    private Trip WithPlaces(Trip trip)
    {
        foreach (var item in trip.Days.SelectMany(day => day.ItineraryItems))
            item.Place = item.PlaceId is { } placeId ? Places[placeId] : null;
        foreach (var day in trip.Days)
            day.Accommodation = day.AccommodationId is { } accommodationId ? Accommodations[accommodationId] : null;
        return trip;
    }

    private Trip WithDestinations(Trip trip)
    {
        foreach (var link in trip.Destinations)
            link.Destination = Destinations[link.DestinationId];
        return trip;
    }
}
