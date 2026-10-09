namespace TravelPlanner.Api.Domain.Entities;

public sealed class WeatherSnapshot
{
    public Guid Id { get; set; }
    public Guid? DestinationId { get; set; }
    public decimal Latitude { get; set; }
    public decimal Longitude { get; set; }
    public string SnapshotType { get; set; } = string.Empty;
    public string PeriodKey { get; set; } = string.Empty;
    public DateTimeOffset FetchedAt { get; set; }
    public DateTimeOffset ExpiresAt { get; set; }
    public string RawData { get; set; } = string.Empty;
    public Destination? Destination { get; set; }
}
