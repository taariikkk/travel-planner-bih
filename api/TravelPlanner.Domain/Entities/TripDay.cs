namespace TravelPlanner.Api.Domain.Entities;

/// <summary>One day of a trip. Created and renumbered only by <see cref="Trip"/>.</summary>
public sealed class TripDay
{
    private TripDay()
    {
    }

    internal TripDay(Guid tripId, int dayNumber, DateOnly? date)
    {
        Id = Guid.NewGuid();
        TripId = tripId;
        DayNumber = dayNumber;
        Date = date;
    }

    public Guid Id { get; private set; }
    public Guid TripId { get; private set; }
    public int DayNumber { get; private set; }
    public DateOnly? Date { get; internal set; }
    public Trip Trip { get; private set; } = null!;
    public List<ItineraryItem> ItineraryItems { get; set; } = [];
}
