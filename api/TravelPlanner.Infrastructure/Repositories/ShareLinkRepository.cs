using Microsoft.EntityFrameworkCore;
using Npgsql;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Infrastructure.Repositories;

public sealed class ShareLinkRepository(ApplicationDbContext context) : IShareLinkRepository
{
    // Ownership is part of the query, as in TripRepository. Only read links are issued.
    private IQueryable<ShareLink> Owned(Guid tripId, Guid userId) =>
        context.ShareLinks.Where(link => link.TripId == tripId && link.Permission == ShareLinkPermission.Read && link.Trip.UserId == userId);

    public Task<bool> OwnsTripAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        context.Trips.AnyAsync(trip => trip.Id == tripId && trip.UserId == userId, cancellationToken);

    public Task<ShareLink?> FindAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        Owned(tripId, userId).AsNoTracking().SingleOrDefaultAsync(cancellationToken);

    public async Task<bool> AddAsync(ShareLink link, CancellationToken cancellationToken)
    {
        context.ShareLinks.Add(link);
        try
        {
            await context.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException
        {
            SqlState: PostgresErrorCodes.ForeignKeyViolation or PostgresErrorCodes.UniqueViolation
        })
        {
            // Otherwise the next save of this request would try to add it again.
            context.Entry(link).State = EntityState.Detached;
            return false;
        }
    }

    public Task DeleteAsync(Guid tripId, Guid userId, CancellationToken cancellationToken) =>
        Owned(tripId, userId).ExecuteDeleteAsync(cancellationToken);

    public Task<Trip?> FindSharedTripAsync(string token, CancellationToken cancellationToken) =>
        context.Trips
            .Where(trip => context.ShareLinks.Any(link => link.TripId == trip.Id && link.Token == token))
            .WithDetails()
            .SingleOrDefaultAsync(cancellationToken);
}
