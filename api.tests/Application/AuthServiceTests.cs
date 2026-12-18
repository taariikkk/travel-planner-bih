using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

public sealed class AuthServiceTests
{
    [Fact]
    public async Task Login_with_unknown_email_still_verifies_a_password_hash()
    {
        var hasher = new CountingHasher();
        var service = new AuthService(new EmptyUsers(), hasher, new FakeTokens());

        var result = await service.LoginAsync(new LoginRequest("nobody@example.com", "password123"), CancellationToken.None);

        Assert.Null(result);
        Assert.Equal(1, hasher.VerifyCalls);
    }

    [Fact]
    public async Task Login_with_oversized_password_skips_hashing()
    {
        var hasher = new CountingHasher();
        var service = new AuthService(new EmptyUsers(), hasher, new FakeTokens());

        var result = await service.LoginAsync(new LoginRequest("nobody@example.com", new string('x', 129)), CancellationToken.None);

        Assert.Null(result);
        Assert.Equal(0, hasher.VerifyCalls);
    }

    private sealed class CountingHasher : IPasswordHasher
    {
        public int VerifyCalls { get; private set; }
        public string Hash(string password) => $"hash:{password}";
        public bool Verify(string password, string passwordHash)
        {
            VerifyCalls++;
            return passwordHash == $"hash:{password}";
        }
    }

    private sealed class EmptyUsers : IUserRepository
    {
        public Task<User?> GetByEmailAsync(string normalizedEmail, CancellationToken cancellationToken) => Task.FromResult<User?>(null);
        public Task<User?> GetByIdAsync(Guid id, CancellationToken cancellationToken) => Task.FromResult<User?>(null);
        public Task AddAsync(User user, CancellationToken cancellationToken) => Task.CompletedTask;
        public Task SaveChangesAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }

    private sealed class FakeTokens : IJwtTokenService
    {
        public AccessToken CreateToken(Guid userId, string email, string displayName, DateTimeOffset now) =>
            new("token", now.AddHours(1));
    }
}
