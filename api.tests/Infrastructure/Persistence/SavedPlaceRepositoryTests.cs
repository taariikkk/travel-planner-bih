using Microsoft.EntityFrameworkCore;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Infrastructure.Repositories;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

public sealed class SavedPlaceRepositoryTests
{
    [PostgisFact]
    public async Task Add_is_idempotent_and_uses_the_database_timestamp()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var destinationId = await SeededDestinationIdAsync(context, "sarajevo");
        var repository = new SavedPlaceRepository(context);

        var first = await repository.AddAsync(new SavedPlace(user.Id, destinationId, null), default);
        var second = await repository.AddAsync(new SavedPlace(user.Id, destinationId, null), default);

        Assert.NotNull(first);
        Assert.Equal(first.Id, second!.Id);
        Assert.NotEqual(default, first.CreatedAt);
        Assert.True(await repository.ExistsForDestinationAsync(user.Id, destinationId, default));
        Assert.Equal(1, await context.SavedPlaces.CountAsync(saved => saved.UserId == user.Id));
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task Removing_another_users_saved_place_finds_nothing_and_keeps_it()
    {
        await using var context = CreateContext();
        var owner = await AddUserAsync(context);
        var otherUser = await AddUserAsync(context);
        var destinationId = await SeededDestinationIdAsync(context, "sarajevo");
        var repository = new SavedPlaceRepository(context);
        var savedPlace = await repository.AddAsync(new SavedPlace(owner.Id, destinationId, null), default);

        Assert.False(await repository.RemoveAsync(savedPlace!.Id, otherUser.Id, default));
        Assert.True(await context.SavedPlaces.AnyAsync(saved => saved.Id == savedPlace.Id));
        await DeleteUserAsync(context, owner.Id, otherUser.Id);
    }

    [PostgisFact]
    public async Task Add_returns_null_for_an_unknown_destination_or_place()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var repository = new SavedPlaceRepository(context);

        Assert.Null(await repository.AddAsync(new SavedPlace(user.Id, Guid.NewGuid(), null), default));
        Assert.Null(await repository.AddAsync(new SavedPlace(user.Id, null, Guid.NewGuid()), default));
        Assert.False(await context.SavedPlaces.AnyAsync(saved => saved.UserId == user.Id));
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task List_returns_only_the_requesting_users_saved_places()
    {
        await using var context = CreateContext();
        var firstUser = await AddUserAsync(context);
        var secondUser = await AddUserAsync(context);
        Guid[] destinations = [await SeededDestinationIdAsync(context, "sarajevo"), await SeededDestinationIdAsync(context, "mostar")];
        var repository = new SavedPlaceRepository(context);
        Assert.NotNull(await repository.AddAsync(new SavedPlace(firstUser.Id, destinations[0], null), default));
        Assert.NotNull(await repository.AddAsync(new SavedPlace(secondUser.Id, destinations[1], null), default));

        var savedPlaces = await repository.ListForUserAsync(firstUser.Id, default);

        Assert.Equal(destinations[0], Assert.Single(savedPlaces).DestinationId);
        await DeleteUserAsync(context, firstUser.Id, secondUser.Id);
    }

    [PostgisFact]
    public async Task A_saved_place_comes_with_the_nearest_of_its_destinations()
    {
        // The nearest is last by name, so that an order by name alone does not pass.
        var unlocated = Destination("Bijela", null, null);
        var blagaj = Destination("Blagaj", 43.2600, 17.8900);
        var mostar = Destination("Mostar", 43.3438, 17.8078);
        var bridge = Place("Stari most", 43.3373, 17.8150, unlocated, blagaj, mostar);

        var saved = Assert.Single(await ListAsync(unlocated, blagaj, mostar, bridge, new SavedPlace(UserId, null, bridge.Id)));

        Assert.Equal(new TripDestinationResponse(mostar.Id, mostar.Slug, "Mostar", "grad", "Federacija BiH", 43.3438, 17.8078, null, null), saved.Destination);
    }

    [PostgisFact]
    public async Task A_record_that_is_not_a_destination_names_a_saved_place_only_when_there_is_no_other()
    {
        var municipality = Destination("Grad Mostar", 43.3374, 17.8151, isDestination: false);
        var mostar = Destination("Mostar", 43.3438, 17.8078);
        var bridge = Place("Stari most", 43.3373, 17.8150, municipality, mostar);
        var mill = Place("Mlin", 43.3375, 17.8152, municipality);

        var list = await ListAsync(municipality, mostar, bridge, mill, new SavedPlace(UserId, null, bridge.Id), new SavedPlace(UserId, null, mill.Id));

        Assert.Equal(mostar.Id, Assert.Single(list, saved => saved.PlaceId == bridge.Id).Destination?.Id);
        Assert.Equal(municipality.Id, Assert.Single(list, saved => saved.PlaceId == mill.Id).Destination?.Id);
    }

    [PostgisFact]
    public async Task A_saved_place_without_a_destination_is_still_described()
    {
        var bridge = Place("Stari most", 43.3373, 17.8150);

        var saved = Assert.Single(await ListAsync(bridge, new SavedPlace(UserId, null, bridge.Id)));

        Assert.Equal(new TripPlaceResponse(bridge.Id, "Stari most", "historic", 43.3373, 17.8150), saved.Place);
        Assert.Null(saved.Destination);
    }

    [PostgisFact]
    public async Task A_saved_destination_describes_itself_and_shows_its_photo_only_with_the_full_credit()
    {
        var jajce = Destination("Jajce", 44.3417, 17.2694);
        (jajce.ImageUrl, jajce.ImageAuthor, jajce.ImageLicense, jajce.ImageSourceUrl, jajce.ImageLicenseUrl) =
            ("https://images.unsplash.com/jajce", "Author", "Unsplash License", "https://unsplash.com/photos/jajce", "https://unsplash.com/license");
        var neum = Destination("Neum", 42.9229, 17.6156);
        (neum.ImageUrl, neum.ImageAuthor, neum.ImageLicense) = ("https://upload.wikimedia.org/neum.jpg", "Author", "CC BY 4.0");

        var list = await ListAsync(jajce, neum, new SavedPlace(UserId, jajce.Id, null), new SavedPlace(UserId, neum.Id, null));

        Assert.All(list, saved => Assert.Null(saved.Place));
        Assert.Equal(
            new TripDestinationResponse(jajce.Id, jajce.Slug, "Jajce", "grad", "Federacija BiH", 44.3417, 17.2694, "https://images.unsplash.com/jajce",
                new ImageAttributionResponse("Author", "Unsplash License", "https://unsplash.com/photos/jajce", "https://unsplash.com/license")),
            Assert.Single(list, saved => saved.DestinationId == jajce.Id).Destination);
        var uncredited = Assert.Single(list, saved => saved.DestinationId == neum.Id).Destination;
        Assert.Equal(("Neum", null, null), (uncredited?.Name, uncredited?.ImageUrl, uncredited?.ImageAttribution));
    }

    [PostgisFact]
    public async Task The_list_is_newest_first_whether_a_destination_or_a_place_was_saved()
    {
        var jajce = Destination("Jajce", 44.3417, 17.2694);
        var bridge = Place("Stari most", 43.3373, 17.8150);
        var mill = Place("Mlin", 43.3375, 17.8152);

        var list = await ListAsync(jajce, bridge, mill,
            SavedAt(new SavedPlace(UserId, null, bridge.Id), minute: 1),
            SavedAt(new SavedPlace(UserId, null, mill.Id), minute: 3),
            SavedAt(new SavedPlace(UserId, jajce.Id, null), minute: 2));

        Assert.Equal([mill.Id, jajce.Id, bridge.Id], list.Select(saved => saved.PlaceId ?? saved.DestinationId!.Value));
    }

    [PostgisFact]
    public async Task Database_enforces_exactly_one_target_and_unique_targets_per_user()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var destinationId = await SeededDestinationIdAsync(context, "sarajevo");
        var place = new Place
        {
            Id = Guid.NewGuid(), DestinationLinks = [new() { DestinationId = destinationId, IsManual = true }], Name = "Saved place constraint test", Category = "attraction",
            Source = "manual", Location = new NetTopologySuite.Geometries.Point(18.429, 43.859) { SRID = 4326 }
        };
        context.Places.Add(place);
        await context.SaveChangesAsync();

        await Assert.ThrowsAnyAsync<Exception>(() => context.Database.ExecuteSqlInterpolatedAsync(
            $"INSERT INTO \"SavedPlace\" (\"Id\", \"UserId\") VALUES ({Guid.NewGuid()}, {user.Id})"));
        await Assert.ThrowsAnyAsync<Exception>(() => context.Database.ExecuteSqlInterpolatedAsync(
            $"INSERT INTO \"SavedPlace\" (\"Id\", \"UserId\", \"DestinationId\", \"PlaceId\") VALUES ({Guid.NewGuid()}, {user.Id}, {destinationId}, {place.Id})"));

        context.SavedPlaces.Add(new SavedPlace(user.Id, destinationId, null));
        await context.SaveChangesAsync();
        context.SavedPlaces.Add(new SavedPlace(user.Id, destinationId, null));
        await Assert.ThrowsAnyAsync<DbUpdateException>(() => context.SaveChangesAsync());

        context.ChangeTracker.Clear();
        context.SavedPlaces.Add(new SavedPlace(user.Id, null, place.Id));
        await context.SaveChangesAsync();
        context.SavedPlaces.Add(new SavedPlace(user.Id, null, place.Id));
        await Assert.ThrowsAnyAsync<DbUpdateException>(() => context.SaveChangesAsync());

        context.ChangeTracker.Clear();
        await context.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM \"SavedPlace\" WHERE \"UserId\" = {user.Id}");
        await context.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM \"Place\" WHERE \"Id\" = {place.Id}");
        await DeleteUserAsync(context, user.Id);
    }

    private static readonly Guid UserId = Guid.NewGuid();

    /// <summary>
    /// The list over exactly these records. Empty copies shadow the real tables until the transaction ends; a copy has no foreign
    /// keys, so the user does not have to exist.
    /// </summary>
    private static async Task<IReadOnlyList<SavedPlaceResponse>> ListAsync(params object[] records)
    {
        await using var context = CreateContext();
        await using var transaction = await context.Database.BeginTransactionAsync();
        await context.Database.ExecuteSqlRawAsync("""
            CREATE TEMP TABLE "Destination" (LIKE public."Destination" INCLUDING ALL) ON COMMIT DROP;
            CREATE TEMP TABLE "Place" (LIKE public."Place" INCLUDING ALL) ON COMMIT DROP;
            CREATE TEMP TABLE "DestinationPlace" (LIKE public."DestinationPlace" INCLUDING ALL) ON COMMIT DROP;
            CREATE TEMP TABLE "SavedPlace" (LIKE public."SavedPlace" INCLUDING ALL) ON COMMIT DROP
            """);
        context.AddRange(records);
        await context.SaveChangesAsync();
        return await new SavedPlaceRepository(context).ListForUserAsync(UserId, default);
    }

    private static Destination Destination(string name, double? latitude, double? longitude, bool isDestination = true) => new()
    {
        Id = Guid.NewGuid(), Name = name, Slug = $"saved-{Guid.NewGuid():N}", Type = "grad", Source = "manual", Region = "Federacija BiH",
        Description = "Opis", BestTimeToVisit = "Ljeto", BudgetTier = "standard", SuggestedStayMinDays = 1, SuggestedStayMaxDays = 2,
        Latitude = latitude, Longitude = longitude, IsDestination = isDestination
    };

    private static Place Place(string name, double latitude, double longitude, params Destination[] destinations) => new()
    {
        Id = Guid.NewGuid(), Name = name, Category = "historic", Source = "manual",
        Location = new NetTopologySuite.Geometries.Point(longitude, latitude) { SRID = 4326 },
        DestinationLinks = destinations.Select(destination => new DestinationPlace { DestinationId = destination.Id, IsManual = true }).ToList()
    };

    // CURRENT_TIMESTAMP stands still within one transaction, so an order in time has to be written.
    private static SavedPlace SavedAt(SavedPlace saved, int minute)
    {
        typeof(SavedPlace).GetProperty(nameof(SavedPlace.CreatedAt))!
            .SetValue(saved, new DateTimeOffset(2026, 12, 26, 10, minute, 0, TimeSpan.Zero));
        return saved;
    }

    private static ApplicationDbContext CreateContext() => new(new DbContextOptionsBuilder<ApplicationDbContext>()
        .UseNpgsql(Environment.GetEnvironmentVariable("TEST_POSTGIS_CONNECTION"), options => options.UseNetTopologySuite()).Options);

    // A fixed seeded destination, not an arbitrary row: other test classes commit and delete
    // temporary destinations, and an unordered First() can return one of them mid-delete.
    private static Task<Guid> SeededDestinationIdAsync(ApplicationDbContext context, string slug) =>
        context.Destinations.Where(destination => destination.Slug == slug).Select(destination => destination.Id).SingleAsync();

    private static async Task<User> AddUserAsync(ApplicationDbContext context)
    {
        var user = new User { Id = Guid.NewGuid(), Email = $"saved-place-{Guid.NewGuid():N}@example.test", PasswordHash = "hash", DisplayName = "Saved place test" };
        context.Users.Add(user);
        await context.SaveChangesAsync();
        return user;
    }

    private static async Task DeleteUserAsync(ApplicationDbContext context, params Guid[] userIds)
    {
        foreach (var userId in userIds)
            await context.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM \"User\" WHERE \"Id\" = {userId}");
    }
}
