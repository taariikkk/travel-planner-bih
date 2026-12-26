namespace TravelPlanner.Api.Domain.Entities;

public enum AccommodationType
{
    Hotel,
    Guesthouse,
    Hostel,
    Apartment,
    /// <summary>A mountain house for rent, as on Jahorina and Bjelašnica.</summary>
    Chalet,
}

/// <summary>The names the seed files, the database and the API use for <see cref="AccommodationType"/>, in the order they are shown.</summary>
public static class AccommodationTypes
{
    public static IReadOnlyList<AccommodationType> All { get; } =
        [AccommodationType.Hotel, AccommodationType.Guesthouse, AccommodationType.Hostel, AccommodationType.Apartment, AccommodationType.Chalet];

    public static string NameOf(AccommodationType type) => type switch
    {
        AccommodationType.Hotel => "hotel",
        AccommodationType.Guesthouse => "guesthouse",
        AccommodationType.Hostel => "hostel",
        AccommodationType.Apartment => "apartment",
        AccommodationType.Chalet => "chalet",
        _ => throw new ArgumentOutOfRangeException(nameof(type), type, "Unknown accommodation type."),
    };

    /// <summary>Knows only the exact names; "Hotel" and "0" are not types.</summary>
    public static bool TryParse(string? name, out AccommodationType type)
    {
        foreach (var known in All)
        {
            if (NameOf(known) == name)
            {
                type = known;
                return true;
            }
        }
        type = default;
        return false;
    }
}
