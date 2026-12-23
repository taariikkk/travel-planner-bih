using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Api.Tests.WebAPI;

/// <summary>Users kept in memory, so endpoint tests can register and sign in without a database.</summary>
internal sealed class InMemoryUsers : IUserRepository
{
    private readonly List<User> users = [];
    public Task<User?> GetByEmailAsync(string normalizedEmail, CancellationToken cancellationToken) => Task.FromResult(users.SingleOrDefault(user => user.Email == normalizedEmail));
    public Task<User?> GetByIdAsync(Guid id, CancellationToken cancellationToken) => Task.FromResult(users.SingleOrDefault(user => user.Id == id));
    public Task AddAsync(User user, CancellationToken cancellationToken) { users.Add(user); return Task.CompletedTask; }
    public Task SaveChangesAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
