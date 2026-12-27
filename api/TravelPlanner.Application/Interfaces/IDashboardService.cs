using TravelPlanner.Application.DTOs;

namespace TravelPlanner.Application.Interfaces;

public interface IDashboardService
{
    Task<DashboardResponse> GetAsync(Guid userId, CancellationToken cancellationToken);
}
