namespace TravelPlanner.Api.Domain.Entities;

/// <summary>One day of a trip and its items in order. Created, renumbered and filled only by <see cref="Trip"/>.</summary>
public sealed class TripDay
{
    private readonly List<ItineraryItem> itineraryItems = [];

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

    /// <summary>
    /// Where the traveller sleeps the night after this day; null: not chosen. The next day starts there, so one stay is
    /// written on each of its nights and another hotel in the middle of the trip needs no rule of its own.
    /// </summary>
    public Guid? AccommodationId { get; internal set; }

    /// <summary>Loaded only for reading, as <see cref="ItineraryItem.Place"/> is.</summary>
    public Accommodation? Accommodation { get; set; }
    public Trip Trip { get; private set; } = null!;

    /// <summary>In no particular order when just loaded; sort by <see cref="ItineraryItem.Order"/> to show them.</summary>
    public IReadOnlyList<ItineraryItem> ItineraryItems => itineraryItems;

    /// <summary>
    /// Whether <paramref name="item"/> (null: a new one) has no room here. An item already in the day always has,
    /// also when concurrent requests filled the day past the limit.
    /// </summary>
    public bool IsFullFor(ItineraryItem? item) =>
        itineraryItems.Count >= Trip.MaxItemsPerDay && itineraryItems.All(existing => existing != item);

    /// <summary>The last 0-based position <paramref name="item"/> (null: a new one) can take in this day.</summary>
    public int LastPositionFor(ItineraryItem? item) => itineraryItems.Count(existing => existing != item);

    /// <summary>Throws unless <paramref name="item"/> can stand at <paramref name="position"/> in this day (null: at the end).</summary>
    internal void EnsureFits(ItineraryItem? item, int? position)
    {
        if (IsFullFor(item))
            throw new InvalidOperationException($"A day has at most {Trip.MaxItemsPerDay} items.");
        if (position < 0 || position > LastPositionFor(item))
            throw new ArgumentOutOfRangeException(nameof(position), position, $"The last position is {LastPositionFor(item)}.");
    }

    internal void Insert(ItineraryItem item, int? position)
    {
        SortByOrder();
        itineraryItems.Insert(position ?? itineraryItems.Count, item);
        item.TripDayId = Id;
        Renumber();
    }

    internal void Remove(ItineraryItem item)
    {
        SortByOrder();
        itineraryItems.Remove(item);
        Renumber();
    }

    internal void Reorder(IReadOnlyList<Guid> itemIds)
    {
        if (itemIds.Count != itineraryItems.Count || !itineraryItems.Select(item => item.Id).ToHashSet().SetEquals(itemIds))
            throw new ArgumentException("The order must name every item of the day exactly once.", nameof(itemIds));

        var positions = itemIds.Select((id, position) => (id, position)).ToDictionary(entry => entry.id, entry => entry.position);
        itineraryItems.Sort((left, right) => positions[left.Id].CompareTo(positions[right.Id]));
        Renumber();
    }

    // The database returns items in any order, and two concurrent additions may share a number; the id breaks the tie.
    private void SortByOrder() => itineraryItems.Sort((left, right) => (left.Order, left.Id).CompareTo((right.Order, right.Id)));

    private void Renumber()
    {
        for (var order = 0; order < itineraryItems.Count; order++)
            itineraryItems[order].Order = order;
    }
}
