namespace TravelPlanner.Api.Domain.Entities;

/// <summary>A destination on a trip, ordered by <see cref="Position"/> (0..n-1). Managed by <see cref="Trip"/>.</summary>
public sealed class TripDestination
{
    private TripDestination()
    {
    }

    internal TripDestination(Guid tripId, Guid destinationId, int position)
    {
        TripId = tripId;
        DestinationId = destinationId;
        Position = position;
    }

    public Guid TripId { get; private set; }
    public Guid DestinationId { get; private set; }
    public int Position { get; internal set; }
    public Trip Trip { get; private set; } = null!;

    // Public setter: read models and test fakes attach the destination; it guards no trip rule.
    public Destination Destination { get; set; } = null!;
}
