using Microsoft.EntityFrameworkCore;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Infrastructure.Repositories;

public sealed class DestinationRepository(ApplicationDbContext context) : IDestinationRepository
{
    public async Task<IReadOnlyList<Destination>> GetAllWithTranslationsAsync(CancellationToken cancellationToken) =>
        await context.Destinations
            .AsNoTracking()
            .Where(destination => destination.IsRecommendationEligible)
            .Include(destination => destination.Translations)
            .ToListAsync(cancellationToken);

    public Task<DestinationCentre?> FindCentreAsync(Guid id, CancellationToken cancellationToken) =>
        context.Destinations.Where(destination => destination.Id == id)
            .Select(destination => new DestinationCentre(destination.Latitude, destination.Longitude))
            .SingleOrDefaultAsync(cancellationToken);
}
