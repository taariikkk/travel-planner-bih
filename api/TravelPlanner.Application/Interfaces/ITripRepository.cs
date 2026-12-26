using TravelPlanner.Api.Domain.Entities;

namespace TravelPlanner.Application.Interfaces;

/// <summary>Trip persistence. Every read and delete is scoped to the owner in the query itself.</summary>
public interface ITripRepository
{
    /// <summary>Read-only; destinations (with <see cref="TripDestination.Destination"/>) loaded; newest <see cref="Trip.UpdatedAt"/> first.</summary>
    Task<IReadOnlyList<Trip>> ListForUserAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Read-only; destinations and days with their items, places and accommodation loaded; null when missing or not the user's.</summary>
    Task<Trip?> GetDetailsAsync(Guid tripId, Guid userId, CancellationToken cancellationToken);

    /// <summary>Tracked; days with their items and the destination links loaded; null when missing or not the user's.</summary>
    Task<Trip?> FindForUpdateAsync(Guid tripId, Guid userId, CancellationToken cancellationToken);

    Task<int> CountForUserAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>The subset of <paramref name="destinationIds"/> that exists and is a destination (<see cref="Destination.IsDestination"/>).</summary>
    Task<IReadOnlySet<Guid>> FindPlannableDestinationIdsAsync(IReadOnlyCollection<Guid> destinationIds, CancellationToken cancellationToken);

    Task<bool> PlaceExistsAsync(Guid placeId, CancellationToken cancellationToken);

    /// <summary>
    /// Whether every one of them is stored, also when it is no longer offered (<see cref="Accommodation.IsActive"/>): a trip keeps
    /// such a stay, and undoing a change has to be able to bring it back.
    /// </summary>
    Task<bool> AccommodationsExistAsync(IReadOnlyCollection<Guid> accommodationIds, CancellationToken cancellationToken);

    Task AddAsync(Trip trip, CancellationToken cancellationToken);

    /// <summary>Deletes the user's trip; the database cascades its days, items, expenses and destination links.</summary>
    Task<bool> DeleteAsync(Guid tripId, Guid userId, CancellationToken cancellationToken);

    /// <summary>
    /// Saves a trip from <see cref="FindForUpdateAsync"/>. Throws <see cref="Exceptions.StaleItineraryException"/>
    /// when, since it was read, a row it changes or points to was deleted, or the same day or destination was added.
    /// </summary>
    Task SaveChangesAsync(CancellationToken cancellationToken);
}
