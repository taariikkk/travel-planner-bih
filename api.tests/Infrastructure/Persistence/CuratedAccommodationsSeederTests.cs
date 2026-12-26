using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Npgsql;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

public sealed class CuratedAccommodationsSeederTests
{
    private static readonly DateOnly Today = new(2026, 12, 26);

    [PostgisFact]
    public async Task Writes_every_field_and_a_second_run_changes_nothing()
    {
        await using var database = await Database.CreateAsync();
        var full = Record("mostar-hotel-a", "node/1") with
        {
            Phone = "+387 36 000 000", PriceIsApproximate = false, PricePerNight = new(80, 120.5m),
            Image = new("https://upload.wikimedia.org/a.jpg", "Autor", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/",
                "https://commons.wikimedia.org/wiki/File:A.jpg", "Alt bs", "Alt en")
        };

        await database.SeedAsync(full, Record("mostar-hotel-b"));
        var versions = await database.VersionsAsync();
        await database.SeedAsync(full, Record("mostar-hotel-b"));

        Assert.Equal(versions, await database.VersionsAsync());
        await using var context = database.Context();
        var saved = await context.Accommodations.SingleAsync(item => item.ManualKey == "mostar-hotel-a");
        Assert.Equal(database.Mostar, saved.DestinationId);
        Assert.Equal(("manual", "node/1", true), (saved.Source, saved.ExternalId, saved.IsActive));
        Assert.Equal(("Hotel mostar-hotel-a", AccommodationType.Hotel, "Ulica 1"), (saved.Name, saved.Type, saved.Address));
        Assert.Equal((43.34, 17.81, 4326), (saved.Location.Y, saved.Location.X, saved.Location.SRID));
        Assert.Equal(("Opis bs", "Opis en"), (saved.DescriptionBs, saved.DescriptionEn));
        Assert.Equal((80m, 120.5m, false, Today), (saved.PriceMinKM, saved.PriceMaxKM, saved.PriceIsApproximate, saved.PriceCheckedOn));
        Assert.Equal(("https://example.com/p", "https://example.com/", "+387 36 000 000"), (saved.PriceSourceUrl, saved.ContactLink, saved.Phone));
        Assert.Equal(full.Image, new CuratedImage(saved.ImageUrl!, saved.ImageAuthor!, saved.ImageLicense!, saved.ImageLicenseUrl,
            saved.ImageSourceUrl!, saved.ImageAltBs!, saved.ImageAltEn!));
    }

    [PostgisFact]
    public async Task An_edited_record_keeps_its_id_and_a_removed_photo_is_removed()
    {
        await using var database = await Database.CreateAsync();
        var image = new CuratedImage("https://upload.wikimedia.org/a.jpg", "Autor", "CC0", null, "https://commons.wikimedia.org/wiki/File:A.jpg", "Alt", "Alt");
        await database.SeedAsync(Record("mostar-hotel-a") with { Image = image });
        var id = (await database.AllAsync()).Single().Id;

        await database.SeedAsync(Record("mostar-hotel-a") with { Name = "Novi naziv", PricePerNight = new(90, 90) });

        var saved = Assert.Single(await database.AllAsync());
        Assert.Equal((id, "Novi naziv", 90m, 90m), (saved.Id, saved.Name, saved.PriceMinKM, saved.PriceMaxKM));
        Assert.Null(saved.ImageUrl);
        Assert.Null(saved.ImageAltEn);
    }

    // A trip may point to the object, so it is hidden and never deleted.
    [PostgisFact]
    public async Task A_record_that_leaves_its_file_is_hidden_and_comes_back_as_the_same_row()
    {
        await using var database = await Database.CreateAsync();
        await database.SeedAsync(Record("mostar-hotel-a"), Record("mostar-hotel-b"));
        var id = (await database.AllAsync()).Single(item => item.ManualKey == "mostar-hotel-b").Id;

        await database.SeedAsync(Record("mostar-hotel-a"));
        var hidden = await database.AllAsync();
        await database.SeedAsync(Record("mostar-hotel-a"), Record("mostar-hotel-b"));
        var back = await database.AllAsync();

        Assert.Equal([("mostar-hotel-a", true), ("mostar-hotel-b", false)], hidden.Select(item => (item.ManualKey, item.IsActive)));
        Assert.Equal([true, true], back.Select(item => item.IsActive));
        Assert.Equal(id, back.Single(item => item.ManualKey == "mostar-hotel-b").Id);
    }

    [PostgisFact]
    public async Task A_new_key_with_the_same_OSM_id_is_still_the_same_object()
    {
        await using var database = await Database.CreateAsync();
        await database.SeedAsync(Record("mostar-hotel-a", "node/1"));
        var id = (await database.AllAsync()).Single().Id;

        await database.SeedAsync(Record("mostar-hotel-star", "node/1"));

        var saved = Assert.Single(await database.AllAsync());
        Assert.Equal((id, "mostar-hotel-star", true), (saved.Id, saved.ManualKey, saved.IsActive));
    }

    // Correcting two mixed-up OSM ids must not trip over the unique index.
    [PostgisFact]
    public async Task OSM_ids_can_be_swapped_or_taken_over_from_a_hidden_object()
    {
        await using var database = await Database.CreateAsync();
        await database.SeedAsync(Record("mostar-hotel-a", "node/1"), Record("mostar-hotel-b", "node/2"), Record("mostar-hotel-c", "node/3"));

        await database.SeedAsync(Record("mostar-hotel-a", "node/2"), Record("mostar-hotel-b", "node/1"), Record("mostar-hotel-c", "node/3"));
        var swapped = await database.AllAsync();
        await database.SeedAsync(Record("mostar-hotel-a", "node/3"), Record("mostar-hotel-b", "node/1"));
        var taken = await database.AllAsync();

        Assert.Equal(["node/2", "node/1", "node/3"], swapped.Select(item => item.ExternalId));
        Assert.Equal(["node/3", "node/1", null], taken.Select(item => item.ExternalId));
        Assert.Equal([true, true, false], taken.Select(item => item.IsActive));
    }

    [PostgisFact]
    public async Task An_unknown_destination_is_named_and_nothing_is_written()
    {
        await using var database = await Database.CreateAsync();

        var error = await Assert.ThrowsAsync<ValidationException>(() =>
            database.SeedAsync(Record("mostar-hotel-a"), Record("atlantida-hotel-a") with { Destination = "atlantida" }));

        Assert.Contains("atlantida.json", error.Message);
        Assert.Empty(await database.AllAsync());
    }

    [PostgisFact]
    public async Task An_object_far_from_its_destination_is_named_and_nothing_is_written()
    {
        await using var database = await Database.CreateAsync();

        var error = await Assert.ThrowsAsync<ValidationException>(() => database.SeedAsync(
            Record("mostar-hotel-a"), Record("mostar-hotel-daleko") with { Latitude = 43.86, Longitude = 18.42 }));

        Assert.StartsWith("accommodations/mostar.json: mostar-hotel-daleko: ", error.Message);
        Assert.Contains("50 km", error.Message);
        Assert.Empty(await database.AllAsync());
    }

    public static TheoryData<string> BrokenConstraints =>
        ["CK_Accommodation_Contact", "CK_Accommodation_Image", "CK_Accommodation_Price", "CK_Accommodation_Type"];

    [PostgisTheory]
    [MemberData(nameof(BrokenConstraints))]
    public async Task The_database_refuses_what_the_files_may_not_hold(string constraint)
    {
        await using var database = await Database.CreateAsync();
        await database.SeedAsync(Record("mostar-hotel-a"));
        await using var context = database.Context();

        var error = await Assert.ThrowsAsync<PostgresException>(() => constraint switch
        {
            "CK_Accommodation_Contact" => context.Database.ExecuteSqlAsync($"""UPDATE "Accommodation" SET "ContactLink" = NULL"""),
            "CK_Accommodation_Image" => context.Database.ExecuteSqlAsync($"""UPDATE "Accommodation" SET "ImageUrl" = 'https://a.b/c.jpg'"""),
            "CK_Accommodation_Price" => context.Database.ExecuteSqlAsync($"""UPDATE "Accommodation" SET "PriceMinKM" = 500"""),
            _ => context.Database.ExecuteSqlAsync($"""UPDATE "Accommodation" SET "Type" = 'motel'"""),
        });

        Assert.Equal(constraint, error.ConstraintName);
    }

    [PostgisFact]
    public async Task The_shipped_files_fit_the_curated_destinations()
    {
        await using var database = await Database.CreateAsync(withCuratedDestinations: true);
        await using var context = database.Context();
        var seeder = new CuratedAccommodationsSeeder(context, new ShippedFiles(), TimeProvider.System);

        await seeder.SeedAsync(default);

        Assert.Equal(30, await context.Accommodations.CountAsync(item => item.Destination.Slug == "sarajevo" && item.IsActive));
    }

    private static CuratedAccommodation Record(string key, string? externalId = null) => new(
        key, "mostar", $"Hotel {key}", AccommodationType.Hotel, 43.34, 17.81, "Ulica 1", "Opis bs", "Opis en", new(80, 120), true,
        Today, "https://example.com/p", "https://example.com/", null, externalId, null);

    private sealed class ShippedFiles : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Test";
        public string ApplicationName { get; set; } = "Test";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    // SQL identifiers below are generated GUIDs, never user input.
#pragma warning disable EF1002
    /// <summary>Its own schema, because the seeder commits a transaction of its own.</summary>
    private sealed class Database(string connection, string schema) : IAsyncDisposable
    {
        public Guid Mostar { get; } = Guid.NewGuid();

        public ApplicationDbContext Context() => new(new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql(connection, options => options.UseNetTopologySuite()).Options);

        public static async Task<Database> CreateAsync(bool withCuratedDestinations = false)
        {
            var schema = "stays_test_" + Guid.NewGuid().ToString("N");
            var connection = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("TEST_POSTGIS_CONNECTION"))
                { SearchPath = schema + ",public" }.ConnectionString;
            var database = new Database(connection, schema);
            await using var context = database.Context();
            await context.Database.ExecuteSqlRawAsync($"CREATE SCHEMA {schema}");
            foreach (var table in new[] { "Destination", "DestinationTranslation", "Accommodation" })
                await context.Database.ExecuteSqlRawAsync($"CREATE TABLE {schema}.\"{table}\" (LIKE public.\"{table}\" INCLUDING ALL)");
            if (withCuratedDestinations)
            {
                await new CuratedDestinationsSeeder(context, new ShippedFiles()).SeedAsync(default);
                return database;
            }

            context.Destinations.Add(new Destination
            {
                Id = database.Mostar, Name = "Mostar", Slug = "mostar", Type = "grad", Source = "manual", Region = "Federacija BiH",
                Description = "Opis", BestTimeToVisit = "Ljeto", BudgetTier = "standard", Latitude = 43.3373, Longitude = 17.815
            });
            await context.SaveChangesAsync();
            return database;
        }

        public async Task SeedAsync(params CuratedAccommodation[] records)
        {
            await using var context = Context();
            await new CuratedAccommodationsSeeder(context, new ShippedFiles(), TimeProvider.System).SeedAsync(records, default);
        }

        public async Task<IReadOnlyList<Accommodation>> AllAsync()
        {
            await using var context = Context();
            return await context.Accommodations.AsNoTracking().OrderBy(item => item.ManualKey).ToArrayAsync();
        }

        /// <summary>The transaction that last wrote each row: it changes even when an update writes the same values.</summary>
        public async Task<string[]> VersionsAsync()
        {
            await using var context = Context();
            return await context.Database.SqlQuery<string>($"""SELECT "Id"::text || ':' || xmin::text AS "Value" FROM "Accommodation" ORDER BY 1""").ToArrayAsync();
        }

        public async ValueTask DisposeAsync()
        {
            await using var context = Context();
            await context.Database.ExecuteSqlRawAsync($"DROP SCHEMA {schema} CASCADE");
        }
    }
#pragma warning restore EF1002
}
