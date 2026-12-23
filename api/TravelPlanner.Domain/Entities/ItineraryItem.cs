namespace TravelPlanner.Api.Domain.Entities;

/// <summary>
/// One stop of a day: a place from our database, or a free item with only a title ("Ručak").
/// Created, changed and ordered only through <see cref="Trip"/>.
/// </summary>
public sealed class ItineraryItem
{
    public const int MaxTitleLength = 120;
    public const int MaxNotesLength = 500;
    public const int MinDurationMinutes = 5;
    public const int MaxDurationMinutes = 720;

    private ItineraryItem()
    {
    }

    internal ItineraryItem(Guid tripDayId, Guid? placeId, ItineraryItemDetails details)
    {
        Id = Guid.NewGuid();
        TripDayId = tripDayId;
        PlaceId = placeId;
        Update(details);
    }

    public Guid Id { get; private set; }
    public Guid TripDayId { get; internal set; }
    public Guid? PlaceId { get; private set; }

    /// <summary>Set only when there is no place; a place brings its own name.</summary>
    public string? Title { get; private set; }

    /// <summary>A fixed arrival. Null: the schedule works it out.</summary>
    public TimeOnly? StartTime { get; private set; }

    /// <summary>Null: an estimate by the place's category.</summary>
    public int? DurationMinutes { get; private set; }

    /// <summary>How to get here from the stop before. Null: chosen by distance.</summary>
    public TravelMode? TravelMode { get; private set; }

    /// <summary>Position in the day, 0..n-1.</summary>
    public int Order { get; internal set; }

    public string? Notes { get; private set; }
    public TripDay TripDay { get; private set; } = null!;

    // Public setter: read models and test fakes attach the place; it guards no trip rule.
    public Place? Place { get; set; }

    /// <summary>Replaces every detail; nothing changes when one of them is invalid.</summary>
    internal void Update(ItineraryItemDetails details)
    {
        var title = NormalizeTitle(details.Title);
        var notes = string.IsNullOrWhiteSpace(details.Notes) ? null : details.Notes.Trim();
        if (notes?.Length > MaxNotesLength)
            throw new ArgumentException($"Notes have at most {MaxNotesLength} characters.", nameof(details));
        if (details.DurationMinutes is < MinDurationMinutes or > MaxDurationMinutes)
            throw new ArgumentException($"A duration is {MinDurationMinutes} to {MaxDurationMinutes} minutes.", nameof(details));
        if (details.StartTime is { } start && start.Ticks % TimeSpan.TicksPerMinute != 0)
            throw new ArgumentException("A start time is in whole minutes.", nameof(details));
        if (details.TravelMode is { } mode && (PlaceId is null || !Enum.IsDefined(mode)))
            throw new ArgumentException("Only an item with a place is reached on foot or by car.", nameof(details));

        Title = title;
        StartTime = details.StartTime;
        DurationMinutes = details.DurationMinutes;
        TravelMode = details.TravelMode;
        Notes = notes;
    }

    private string? NormalizeTitle(string? title)
    {
        if (PlaceId is not null)
            return title is null ? null : throw new ArgumentException("An item with a place has no title of its own.", nameof(title));

        var trimmed = title?.Trim();
        if (string.IsNullOrEmpty(trimmed) || trimmed.Length > MaxTitleLength)
            throw new ArgumentException($"A free item has a title of 1 to {MaxTitleLength} characters.", nameof(title));
        return trimmed;
    }
}
