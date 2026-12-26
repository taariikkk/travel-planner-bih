using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

/// <summary>Source of places to stay. The MVP reads our curated dataset; a booking API can take its place later.</summary>
public interface IHotelProvider
{
    Task<IReadOnlyList<HotelData>> SearchAsync(HotelQuery query, CancellationToken cancellationToken);
}
