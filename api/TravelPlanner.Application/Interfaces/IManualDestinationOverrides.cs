using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

/// <summary>The manual layer for imported destinations (SeedData/manual-destinations.json).</summary>
public interface IManualDestinationOverrides
{
    IReadOnlyCollection<ManualDestinationOverride> All { get; }
    ManualDestinationOverride? Find(string externalId);
}
