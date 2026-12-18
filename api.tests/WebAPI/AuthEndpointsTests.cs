using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.Interfaces;
using Xunit;

namespace TravelPlanner.Api.Tests.WebAPI;

public sealed class AuthEndpointsTests
{
    [Fact]
    public async Task Register_returns_created_token_and_user_without_password_hash()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/api/auth/register", new { email = "tarik@example.com", password = "password123", displayName = "Tarik" });
        var body = await ReadJsonAsync(response);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.False(string.IsNullOrWhiteSpace(body.RootElement.GetProperty("accessToken").GetString()));
        Assert.Equal("tarik@example.com", body.RootElement.GetProperty("user").GetProperty("email").GetString());
        Assert.False(body.RootElement.GetProperty("user").TryGetProperty("passwordHash", out _));
    }

    [Fact]
    public async Task Register_rejects_duplicate_email_and_invalid_request()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        var first = await client.PostAsJsonAsync("/api/auth/register", new { email = "tarik@example.com", password = "password123", displayName = "Tarik" });
        var duplicate = await client.PostAsJsonAsync("/api/auth/register", new { email = "TARIK@example.com", password = "password123", displayName = "Tarik" });
        var invalid = await client.PostAsJsonAsync("/api/auth/register", new { email = "invalid", password = "short", displayName = "" });

        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
    }

    [Fact]
    public async Task Login_returns_token_and_rejects_invalid_credentials_or_empty_fields()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        await RegisterAsync(client);

        var login = await client.PostAsJsonAsync("/api/auth/login", new { email = "tarik@example.com", password = "password123" });
        var wrongPassword = await client.PostAsJsonAsync("/api/auth/login", new { email = "tarik@example.com", password = "wrong-password" });
        var emptyFields = await client.PostAsJsonAsync("/api/auth/login", new { email = "", password = "" });

        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, wrongPassword.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, emptyFields.StatusCode);
    }

    [Fact]
    public async Task Profile_requires_token_and_only_updates_allowed_fields()
    {
        using var factory = new ApiFactory();
        using var anonymousClient = factory.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymousClient.GetAsync("/api/users/me")).StatusCode);

        var token = await RegisterAsync(anonymousClient);
        anonymousClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var initial = await ReadJsonAsync(await anonymousClient.GetAsync("/api/users/me"));
        var update = await anonymousClient.PutAsJsonAsync("/api/users/me", new
        {
            displayName = "Novi Tarik",
            preferences = new[] { "priroda", "hrana" },
            email = "should-not-change@example.com",
            password = "should-not-change"
        });
        var updated = await ReadJsonAsync(update);

        Assert.Equal(HttpStatusCode.OK, update.StatusCode);
        Assert.Equal(initial.RootElement.GetProperty("email").GetString(), updated.RootElement.GetProperty("email").GetString());
        Assert.Equal("Novi Tarik", updated.RootElement.GetProperty("displayName").GetString());
        Assert.Equal(["priroda", "hrana"], updated.RootElement.GetProperty("preferences").EnumerateArray().Select(value => value.GetString()!).ToArray());
    }

    [Fact]
    public async Task Register_and_profile_reject_oversized_fields()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        var longPassword = await client.PostAsJsonAsync("/api/auth/register",
            new { email = "a@example.com", password = new string('x', 129), displayName = "Tarik" });
        var longName = await client.PostAsJsonAsync("/api/auth/register",
            new { email = "b@example.com", password = "password123", displayName = new string('x', 101) });
        var longEmail = await client.PostAsJsonAsync("/api/auth/register",
            new { email = new string('x', 250) + "@example.com", password = "password123", displayName = "Tarik" });

        var token = await RegisterAsync(client);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var tooManyPreferences = await client.PutAsJsonAsync("/api/users/me",
            new { displayName = "Tarik", preferences = Enumerable.Range(0, 21).Select(index => $"tag{index}").ToArray() });
        var longPreference = await client.PutAsJsonAsync("/api/users/me",
            new { displayName = "Tarik", preferences = new[] { new string('x', 51) } });

        Assert.Equal(HttpStatusCode.BadRequest, longPassword.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, longName.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, longEmail.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, tooManyPreferences.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, longPreference.StatusCode);
    }

    [Fact]
    public async Task Login_with_unknown_email_or_oversized_password_is_rejected()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        await RegisterAsync(client);

        var unknown = await client.PostAsJsonAsync("/api/auth/login", new { email = "nobody@example.com", password = "password123" });
        var oversized = await client.PostAsJsonAsync("/api/auth/login", new { email = "tarik@example.com", password = new string('x', 129) });

        Assert.Equal(HttpStatusCode.Unauthorized, unknown.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, oversized.StatusCode);
    }

    [Fact]
    public async Task Auth_endpoints_are_rate_limited_per_client_ip()
    {
        using var factory = new ApiFactory(authPermitLimit: 2);
        using var client = factory.CreateClient();

        var first = await client.PostAsJsonAsync("/api/auth/login", new { email = "tarik@example.com", password = "password123" });
        var second = await client.PostAsJsonAsync("/api/auth/login", new { email = "tarik@example.com", password = "password123" });
        var third = await client.PostAsJsonAsync("/api/auth/register", new { email = "new@example.com", password = "password123", displayName = "Tarik" });

        Assert.Equal(HttpStatusCode.Unauthorized, first.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, second.StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, third.StatusCode);
    }

    [Fact]
    public void Startup_rejects_a_jwt_key_shorter_than_256_bits()
    {
        using var factory = new ShortKeyApiFactory();

        var exception = Assert.Throws<InvalidOperationException>(() => factory.CreateClient());
        Assert.Contains("JWT key", exception.Message);
    }

    private static async Task<string> RegisterAsync(HttpClient client)
    {
        var response = await client.PostAsJsonAsync("/api/auth/register", new { email = "tarik@example.com", password = "password123", displayName = "Tarik" });
        var body = await ReadJsonAsync(response);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return body.RootElement.GetProperty("accessToken").GetString()!;
    }

    private static async Task<JsonDocument> ReadJsonAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonDocument.Parse(body);
    }

    private sealed class ShortKeyApiFactory : TestApiFactory
    {
        protected override string JwtKey => "too-short-key";
    }

    private sealed class ApiFactory(int authPermitLimit = 10) : TestApiFactory
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.ConfigureAppConfiguration(configuration => configuration.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["RateLimiting:AuthPermitLimit"] = authPermitLimit.ToString(),
                ["RateLimiting:AuthWindowSeconds"] = "60"
            }));
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IUserRepository>();
                services.AddSingleton<InMemoryUserRepository>();
                services.AddScoped<IUserRepository>(provider => provider.GetRequiredService<InMemoryUserRepository>());
            });
        }
    }

    private sealed class InMemoryUserRepository : IUserRepository
    {
        private readonly List<User> users = [];

        public Task<User?> GetByEmailAsync(string normalizedEmail, CancellationToken cancellationToken) =>
            Task.FromResult(users.SingleOrDefault(user => user.Email == normalizedEmail));

        public Task<User?> GetByIdAsync(Guid id, CancellationToken cancellationToken) =>
            Task.FromResult(users.SingleOrDefault(user => user.Id == id));

        public Task AddAsync(User user, CancellationToken cancellationToken)
        {
            users.Add(user);
            return Task.CompletedTask;
        }

        public Task SaveChangesAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }
}
