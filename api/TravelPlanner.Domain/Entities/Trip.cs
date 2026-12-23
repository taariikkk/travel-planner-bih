namespace TravelPlanner.Api.Domain.Entities;

/// <summary>
/// A user's trip. Days are derived from <see cref="DayCount"/> (dated when <see cref="StartDate"/> is set),
/// and itinerary items follow their day number when the trip is rescheduled.
/// </summary>
public sealed class Trip
{
    public const int MaxTitleLength = 100;
    public const int MaxDays = 30;
    public const int MaxTravelers = 20;
    public const int MaxDestinations = 10;

    private readonly List<TripDay> days = [];
    private readonly List<TripDestination> destinations = [];

    private Trip()
    {
    }

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public string Title { get; private set; } = string.Empty;
    public DateOnly? StartDate { get; private set; }
    public DateOnly? EndDate { get; private set; }
    public int DayCount { get; private set; }
    public int Travelers { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    public User User { get; private set; } = null!;
    public IReadOnlyList<TripDay> Days => days;
    public IReadOnlyList<TripDestination> Destinations => destinations;
    public List<Expense> Expenses { get; private set; } = [];

    public static Trip Plan(
        Guid userId,
        string title,
        DateOnly? startDate,
        int dayCount,
        int travelers,
        IReadOnlyList<Guid> destinationIds,
        DateTimeOffset now)
    {
        var trip = new Trip
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Title = NormalizeTitle(title),
            Travelers = GuardTravelers(travelers),
            CreatedAt = now,
        };
        GuardDestinations(destinationIds);
        trip.Reschedule(startDate, dayCount, removePlannedDays: false, now);
        trip.SetDestinations(destinationIds, now);
        return trip;
    }

    public void UpdateDetails(string title, int travelers, DateTimeOffset now)
    {
        var normalizedTitle = NormalizeTitle(title);
        Travelers = GuardTravelers(travelers);
        Title = normalizedTitle;
        UpdatedAt = now;
    }

    /// <summary>Number of itinerary items on the days a trip of <paramref name="dayCount"/> days would drop.</summary>
    public int PlannedItemsBeyond(int dayCount) =>
        days.Where(day => day.DayNumber > dayCount).Sum(day => day.ItineraryItems.Count);

    public void Reschedule(DateOnly? startDate, int dayCount, bool removePlannedDays, DateTimeOffset now)
    {
        if (dayCount is < 1 or > MaxDays)
            throw new ArgumentOutOfRangeException(nameof(dayCount), dayCount, $"A trip has 1 to {MaxDays} days.");
        if (!removePlannedDays && PlannedItemsBeyond(dayCount) > 0)
            throw new InvalidOperationException("Shortening the trip would remove days with planned items.");

        days.RemoveAll(day => day.DayNumber > dayCount);
        for (var dayNumber = 1; dayNumber <= dayCount; dayNumber++)
        {
            if (days.All(day => day.DayNumber != dayNumber))
                days.Add(new TripDay(Id, dayNumber, date: null));
        }
        days.Sort((left, right) => left.DayNumber.CompareTo(right.DayNumber));
        foreach (var day in days)
            day.Date = startDate?.AddDays(day.DayNumber - 1);

        StartDate = startDate;
        DayCount = dayCount;
        EndDate = startDate?.AddDays(dayCount - 1);
        UpdatedAt = now;
    }

    /// <summary>
    /// Replaces the destination list with <paramref name="destinationIds"/> in that order. Links that stay keep
    /// their instance and only move, so a tracked aggregate never sees two links with the same key.
    /// </summary>
    public void SetDestinations(IReadOnlyList<Guid> destinationIds, DateTimeOffset now)
    {
        GuardDestinations(destinationIds);

        destinations.RemoveAll(link => !destinationIds.Contains(link.DestinationId));
        for (var position = 0; position < destinationIds.Count; position++)
        {
            var link = destinations.FirstOrDefault(existing => existing.DestinationId == destinationIds[position]);
            if (link is null)
                destinations.Add(new TripDestination(Id, destinationIds[position], position));
            else
                link.Position = position;
        }
        destinations.Sort((left, right) => left.Position.CompareTo(right.Position));
        UpdatedAt = now;
    }

    /// <summary>Appends a destination; returns <c>false</c> without any change when it is already on the trip.</summary>
    public bool AddDestination(Guid destinationId, DateTimeOffset now)
    {
        if (destinations.Any(link => link.DestinationId == destinationId))
            return false;
        if (destinations.Count >= MaxDestinations)
            throw new InvalidOperationException($"A trip has at most {MaxDestinations} destinations.");

        destinations.Add(new TripDestination(Id, destinationId, destinations.Count));
        UpdatedAt = now;
        return true;
    }

    private static string NormalizeTitle(string title)
    {
        var trimmed = title?.Trim();
        if (string.IsNullOrEmpty(trimmed) || trimmed.Length > MaxTitleLength)
            throw new ArgumentException($"A trip title has 1 to {MaxTitleLength} characters.", nameof(title));
        return trimmed;
    }

    private static int GuardTravelers(int travelers) =>
        travelers is < 1 or > MaxTravelers
            ? throw new ArgumentOutOfRangeException(nameof(travelers), travelers, $"A trip has 1 to {MaxTravelers} travelers.")
            : travelers;

    private static void GuardDestinations(IReadOnlyList<Guid> destinationIds)
    {
        if (destinationIds.Count > MaxDestinations)
            throw new ArgumentException($"A trip has at most {MaxDestinations} destinations.", nameof(destinationIds));
        if (destinationIds.Distinct().Count() != destinationIds.Count)
            throw new ArgumentException("A destination appears only once on a trip.", nameof(destinationIds));
    }
}
