using Microsoft.EntityFrameworkCore;
using Npgsql;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Services;
using TravelPlanner.Infrastructure.Repositories;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

public sealed class ShareLinkRepositoryTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 28, 10, 0, 0, TimeSpan.Zero);

    [PostgisFact]
    public async Task A_link_reads_back_and_opens_the_whole_trip_until_it_is_turned_off()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id, trip => trip.AddItem(2, null, new ItineraryItemDetails("Ručak", Notes: "Kod 4711"), null, Now));

        var link = await ServeAsync(service => service.ShareAsync(user.Id, trip.Id, default));

        Assert.Equal(new TripSharing(link), await ServeAsync(service => service.GetAsync(user.Id, trip.Id, default)));
        var shared = await ServeAsync(service => service.OpenAsync(link!.Token, default));
        Assert.Equal(("Trip", 3), (shared!.Title, shared.Days.Count));
        Assert.Equal("Ručak", Assert.Single(shared.Days[1].Items).Title);

        Assert.True(await ServeAsync(service => service.StopAsync(user.Id, trip.Id, default)));
        Assert.Null(await ServeAsync(service => service.OpenAsync(link!.Token, default)));
        Assert.Equal(new TripSharing(null), await ServeAsync(service => service.GetAsync(user.Id, trip.Id, default)));
        await DeleteUsersAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task Requests_at_the_same_moment_get_one_link()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);

        var links = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => ServeAsync(service => service.ShareAsync(user.Id, trip.Id, default))));

        Assert.Single(links.Select(link => link!.Token).Distinct());
        Assert.Equal(1, await context.ShareLinks.CountAsync(link => link.TripId == trip.Id));
        await DeleteUsersAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task A_link_that_was_made_first_wins_and_a_deleted_trip_gets_none()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);
        ShareLinkResponse? first = null;

        var second = await ServeAsync(
            service => service.ShareAsync(user.Id, trip.Id, default),
            beforeSave: async () => first = await ServeAsync(service => service.ShareAsync(user.Id, trip.Id, default)));

        Assert.NotNull(first);
        Assert.Equal(first.Token, second!.Token);

        var other = await AddTripAsync(context, user.Id);
        Assert.Null(await ServeAsync(
            service => service.ShareAsync(user.Id, other.Id, default),
            beforeSave: async () =>
            {
                await using var elsewhere = CreateContext();
                await new TripRepository(elsewhere).DeleteAsync(other.Id, user.Id, default);
            }));
        await DeleteUsersAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task Another_user_neither_sees_nor_turns_off_the_link()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var stranger = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);
        var link = await ServeAsync(service => service.ShareAsync(user.Id, trip.Id, default));

        await using (var other = CreateContext())
        {
            var links = new ShareLinkRepository(other);
            Assert.False(await links.OwnsTripAsync(trip.Id, stranger.Id, default));
            Assert.Null(await links.FindAsync(trip.Id, stranger.Id, default));
            await links.DeleteAsync(trip.Id, stranger.Id, default);
        }

        Assert.NotNull(await ServeAsync(service => service.OpenAsync(link!.Token, default)));
        await DeleteUsersAsync(context, user.Id, stranger.Id);
    }

    [PostgisFact]
    public async Task Deleting_the_trip_deletes_its_link()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);
        var link = await ServeAsync(service => service.ShareAsync(user.Id, trip.Id, default));

        Assert.True(await new TripRepository(context).DeleteAsync(trip.Id, user.Id, default));

        Assert.Null(await ServeAsync(service => service.OpenAsync(link!.Token, default)));
        Assert.False(await context.ShareLinks.AnyAsync(stored => stored.TripId == trip.Id));
        await DeleteUsersAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task The_database_keeps_known_permissions_and_unique_tokens()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripAsync(context, user.Id);
        var other = await AddTripAsync(context, user.Id);
        var token = ShareLink.Create(trip.Id, ShareLinkPermission.Read, Now).Token;
        Task<int> Insert(Guid tripId, string value, string permission) => context.Database.ExecuteSqlInterpolatedAsync(
            $"INSERT INTO \"ShareLink\" (\"Id\", \"TripId\", \"Token\", \"Permission\") VALUES ({Guid.NewGuid()}, {tripId}, {value}, {permission})");

        await Insert(trip.Id, token, "read");
        await Insert(trip.Id, new string('e', ShareLink.TokenLength), "edit");

        Assert.Equal("CK_ShareLink_Permission", (await Assert.ThrowsAsync<PostgresException>(() => Insert(other.Id, new string('o', 22), "owner"))).ConstraintName);
        Assert.Equal("IX_ShareLink_Token", (await Assert.ThrowsAsync<PostgresException>(() => Insert(other.Id, token, "read"))).ConstraintName);
        await DeleteUsersAsync(context, user.Id);
    }

    /// <summary>One request, from the service down to the database. <paramref name="beforeSave"/> runs once, between its read and its write.</summary>
    private static async Task<T> ServeAsync<T>(Func<ShareService, Task<T>> request, Func<Task>? beforeSave = null)
    {
        await using var context = CreateContext();
        context.SavingChanges += (_, _) =>
        {
            var run = beforeSave;
            beforeSave = null;
            run?.Invoke().GetAwaiter().GetResult();
        };
        return await request(new ShareService(new ShareLinkRepository(context), new Clock()));
    }

    private static async Task<Trip> AddTripAsync(ApplicationDbContext context, Guid userId, Action<Trip>? plan = null)
    {
        var trip = Trip.Plan(userId, "Trip", null, 3, 2, [], Now);
        plan?.Invoke(trip);
        await new TripRepository(context).AddAsync(trip, default);
        return trip;
    }

    private static ApplicationDbContext CreateContext() => new(new DbContextOptionsBuilder<ApplicationDbContext>()
        .UseNpgsql(Environment.GetEnvironmentVariable("TEST_POSTGIS_CONNECTION"), options => options.UseNetTopologySuite()).Options);

    private static async Task<User> AddUserAsync(ApplicationDbContext context)
    {
        var user = new User { Id = Guid.NewGuid(), Email = $"share-{Guid.NewGuid():N}@example.test", PasswordHash = "hash", DisplayName = "Share test" };
        context.Users.Add(user);
        await context.SaveChangesAsync();
        return user;
    }

    private static async Task DeleteUsersAsync(ApplicationDbContext context, params Guid[] userIds)
    {
        foreach (var userId in userIds)
            await context.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM \"User\" WHERE \"Id\" = {userId}");
    }

    private sealed class Clock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Now;
    }
}
