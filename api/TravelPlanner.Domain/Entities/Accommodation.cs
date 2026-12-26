using NetTopologySuite.Geometries;

namespace TravelPlanner.Api.Domain.Entities;

/// <summary>A place to stay near one destination, written by the seeder from SeedData/accommodations.</summary>
public sealed class Accommodation
{
    public const int MaxKeyLength = 120, MaxNameLength = 100, MaxAddressLength = 200, MaxDescriptionLength = 600;
    public const int MaxPhoneLength = 40, MaxExternalIdLength = 32;
    public const decimal MaxPriceKm = 10_000m;

    public Guid Id { get; set; }
    public Guid DestinationId { get; set; }

    /// <summary>The key of the record in its seed file. It never changes, so the row keeps its id when the record is edited.</summary>
    public string ManualKey { get; set; } = string.Empty;

    /// <summary>False once the record has left its file. The row stays, because a trip may still point to it.</summary>
    public bool IsActive { get; set; } = true;
    public string Source { get; set; } = "manual";

    /// <summary>OpenStreetMap id ("node/123"), when the object is on that map.</summary>
    public string? ExternalId { get; set; }
    public string Name { get; set; } = string.Empty;
    public AccommodationType Type { get; set; }
    public Point Location { get; set; } = null!;
    public string Address { get; set; } = string.Empty;
    public string DescriptionBs { get; set; } = string.Empty;
    public string DescriptionEn { get; set; } = string.Empty;

    // A room for two, one night: the lowest and the highest price that was found on PriceCheckedOn.
    public decimal PriceMinKM { get; set; }
    public decimal PriceMaxKM { get; set; }
    public bool PriceIsApproximate { get; set; } = true;
    public DateOnly PriceCheckedOn { get; set; }
    public string PriceSourceUrl { get; set; } = string.Empty;

    /// <summary>The object's own page. At least one of this and <see cref="Phone"/> is set.</summary>
    public string? ContactLink { get; set; }
    public string? Phone { get; set; }
    public string? ImageUrl { get; set; }
    public string? ImageAuthor { get; set; }
    public string? ImageLicense { get; set; }
    public string? ImageLicenseUrl { get; set; }
    public string? ImageSourceUrl { get; set; }
    public string? ImageAltBs { get; set; }
    public string? ImageAltEn { get; set; }
    public Destination Destination { get; set; } = null!;
}
