using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Infrastructure.Security;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

public sealed class ApplicationDbContextModelTests
{
    [Fact]
    public void Model_maps_users_to_the_User_table()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql("Host=localhost;Database=travelplanner", options => options.UseNetTopologySuite())
            .Options;

        using var context = new ApplicationDbContext(options);

        Assert.Equal("User", context.Model.FindEntityType("TravelPlanner.Api.Domain.Entities.User")!.GetTableName());
    }

    [Fact]
    public void Curated_content_is_not_seeded_by_the_model()
    {
        // CuratedDestinationsSeeder writes it from SeedData/curated-destinations; content does not live in C#.
        using var context = CreateContext();
        var model = context.GetService<IDesignTimeModel>().Model;

        Assert.Empty(model.FindEntityType(typeof(Destination))!.GetSeedData());
        Assert.Empty(model.FindEntityType(typeof(DestinationTranslation))!.GetSeedData());
    }

    [Fact]
    public void Model_maps_all_travel_entities_to_their_database_tables()
    {
        using var context = CreateContext();

        Assert.Equal("Destination", context.Model.FindEntityType(typeof(Destination))!.GetTableName());
        Assert.Equal("DestinationTranslation", context.Model.FindEntityType(typeof(DestinationTranslation))!.GetTableName());
        Assert.Equal("Place", context.Model.FindEntityType(typeof(Place))!.GetTableName());
        Assert.Equal("Trip", context.Model.FindEntityType(typeof(Trip))!.GetTableName());
        Assert.Equal("TripDay", context.Model.FindEntityType(typeof(TripDay))!.GetTableName());
        Assert.Equal("TripDestination", context.Model.FindEntityType(typeof(TripDestination))!.GetTableName());
        Assert.Equal("ItineraryItem", context.Model.FindEntityType(typeof(ItineraryItem))!.GetTableName());
        Assert.Equal("Expense", context.Model.FindEntityType(typeof(Expense))!.GetTableName());
        Assert.Equal("Accommodation", context.Model.FindEntityType(typeof(Accommodation))!.GetTableName());
        Assert.Equal("WeatherSnapshot", context.Model.FindEntityType(typeof(WeatherSnapshot))!.GetTableName());
        Assert.Equal("SavedPlace", context.Model.FindEntityType(typeof(SavedPlace))!.GetTableName());
        Assert.Equal("ShareLink", context.Model.FindEntityType(typeof(ShareLink))!.GetTableName());
    }

    [Fact]
    public void Model_maps_collections_currency_geography_and_ordering_constraints()
    {
        using var context = CreateContext();

        var user = context.Model.FindEntityType(typeof(User))!;
        var destination = context.Model.FindEntityType(typeof(Destination))!;
        var place = context.Model.FindEntityType(typeof(Place))!;
        var translation = context.Model.FindEntityType(typeof(DestinationTranslation))!;
        var expense = context.Model.FindEntityType(typeof(Expense))!;
        var tripDay = context.Model.FindEntityType(typeof(TripDay))!;
        var itineraryItem = context.Model.FindEntityType(typeof(ItineraryItem))!;
        var savedPlace = context.Model.FindEntityType(typeof(SavedPlace))!;
        var weather = context.Model.FindEntityType(typeof(WeatherSnapshot))!;

        Assert.Equal("text[]", user.FindProperty(nameof(User.Preferences))!.GetColumnType());
        Assert.Equal("text[]", destination.FindProperty(nameof(Destination.Tags))!.GetColumnType());
        Assert.Equal("text[]", destination.FindProperty(nameof(Destination.BestSeasons))!.GetColumnType());
        Assert.Equal("text[]", destination.FindProperty(nameof(Destination.ManualOverrideFields))!.GetColumnType());
        Assert.True(destination.FindProperty(nameof(Destination.ExternalId))!.IsNullable);
        Assert.True(destination.FindProperty(nameof(Destination.Population))!.IsNullable);
        Assert.True(destination.FindProperty(nameof(Destination.Latitude))!.IsNullable);
        Assert.True(destination.FindProperty(nameof(Destination.Longitude))!.IsNullable);
        Assert.Equal(16, destination.FindProperty(nameof(Destination.BudgetTier))!.GetMaxLength());
        Assert.Equal(180, destination.FindProperty(nameof(Destination.Slug))!.GetMaxLength());
        Assert.False(destination.FindProperty(nameof(Destination.Slug))!.IsNullable);
        Assert.Contains(destination.GetIndexes(), index => index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual([nameof(Destination.ExternalId)]));
        Assert.Contains(destination.GetIndexes(), index => index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual([nameof(Destination.Slug)]));
        Assert.Single(destination.GetIndexes(), index => !index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual([nameof(Destination.Name)]));
        Assert.Equal("integer[]", destination.FindProperty(nameof(Destination.BestMonths))!.GetColumnType());
        Assert.Equal("text[]", destination.FindProperty(nameof(Destination.DailyBudgetExcludes))!.GetColumnType());
        Assert.Equal("numeric(8,2)", destination.FindProperty(nameof(Destination.DailyBudgetMinKm))!.GetColumnType());
        Assert.Equal("numeric(8,2)", destination.FindProperty(nameof(Destination.DailyMealsMaxKm))!.GetColumnType());
        Assert.True(destination.FindProperty(nameof(Destination.SuggestedStayRecommendedDays))!.IsNullable);
        Assert.True(translation.FindProperty(nameof(DestinationTranslation.ImageAlt))!.IsNullable);
        Assert.Equal("geometry (point,4326)", place.FindProperty(nameof(Place.Location))!.GetColumnType());
        Assert.Contains(translation.GetIndexes(), index => index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual([nameof(DestinationTranslation.DestinationId), nameof(DestinationTranslation.LanguageCode)]));
        Assert.Equal("numeric(18,2)", expense.FindProperty(nameof(Expense.AmountKM))!.GetColumnType());
        Assert.Contains(tripDay.GetIndexes(), index => index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual([nameof(TripDay.TripId), nameof(TripDay.DayNumber)]));
        // Not unique: swapping two items in one save would break a unique index half-way. The domain keeps 0..n-1.
        Assert.Contains(itineraryItem.GetIndexes(), index => !index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual([nameof(ItineraryItem.TripDayId), nameof(ItineraryItem.Order)]));
        Assert.Equal("CURRENT_TIMESTAMP", savedPlace.FindProperty(nameof(SavedPlace.CreatedAt))!.GetDefaultValueSql());
        Assert.Contains(savedPlace.GetIndexes(), index => index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual([nameof(SavedPlace.UserId), nameof(SavedPlace.DestinationId)]));
        Assert.Contains(savedPlace.GetIndexes(), index => index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual([nameof(SavedPlace.UserId), nameof(SavedPlace.PlaceId)]));
        Assert.True(weather.FindProperty(nameof(WeatherSnapshot.DestinationId))!.IsNullable);
        Assert.Equal("jsonb", weather.FindProperty(nameof(WeatherSnapshot.RawData))!.GetColumnType());
        Assert.Equal("numeric(6,4)", weather.FindProperty(nameof(WeatherSnapshot.Latitude))!.GetColumnType());
        Assert.Contains(weather.GetIndexes(), index => index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual([
            nameof(WeatherSnapshot.SnapshotType), nameof(WeatherSnapshot.Latitude), nameof(WeatherSnapshot.Longitude), nameof(WeatherSnapshot.PeriodKey)]));
        var designTimeSavedPlace = context.GetService<IDesignTimeModel>().Model.FindEntityType(typeof(SavedPlace))!;
        Assert.Contains(designTimeSavedPlace.GetCheckConstraints(), constraint => constraint.Name == "CK_SavedPlace_ExactlyOneTarget");
    }

    [Fact]
    public void Model_maps_trip_planning_columns_and_constraints()
    {
        using var context = CreateContext();

        var trip = context.Model.FindEntityType(typeof(Trip))!;
        var tripDay = context.Model.FindEntityType(typeof(TripDay))!;
        var tripDestination = context.Model.FindEntityType(typeof(TripDestination))!;

        Assert.True(trip.FindProperty(nameof(Trip.StartDate))!.IsNullable);
        Assert.True(trip.FindProperty(nameof(Trip.EndDate))!.IsNullable);
        Assert.False(trip.FindProperty(nameof(Trip.DayCount))!.IsNullable);
        Assert.True(tripDay.FindProperty(nameof(TripDay.Date))!.IsNullable);
        Assert.Equal(100, trip.FindProperty(nameof(Trip.Title))!.GetMaxLength());
        Assert.Equal("CURRENT_TIMESTAMP", trip.FindProperty(nameof(Trip.CreatedAt))!.GetDefaultValueSql());
        Assert.Equal("CURRENT_TIMESTAMP", trip.FindProperty(nameof(Trip.UpdatedAt))!.GetDefaultValueSql());
        Assert.Equal(ValueGenerated.Never, trip.FindProperty(nameof(Trip.Id))!.ValueGenerated);
        Assert.Equal(ValueGenerated.Never, tripDay.FindProperty(nameof(TripDay.Id))!.ValueGenerated);
        // A night: an accommodation is hidden when it leaves its file, never deleted, so a trip can always show it.
        Assert.True(tripDay.FindProperty(nameof(TripDay.AccommodationId))!.IsNullable);
        Assert.Equal(DeleteBehavior.Restrict, Assert.Single(tripDay.GetForeignKeys(), key => key.PrincipalEntityType.ClrType == typeof(Accommodation)).DeleteBehavior);
        Assert.Equal(DeleteBehavior.Cascade, Assert.Single(trip.GetForeignKeys(), key => key.PrincipalEntityType.ClrType == typeof(User)).DeleteBehavior);

        Assert.Equal("TripDestination", tripDestination.GetTableName());
        Assert.Equal(
            [nameof(TripDestination.TripId), nameof(TripDestination.DestinationId)],
            tripDestination.FindPrimaryKey()!.Properties.Select(property => property.Name));
        Assert.Equal(DeleteBehavior.Cascade, Assert.Single(tripDestination.GetForeignKeys(), key => key.PrincipalEntityType.ClrType == typeof(Trip)).DeleteBehavior);
        Assert.Equal(DeleteBehavior.Cascade, Assert.Single(tripDestination.GetForeignKeys(), key => key.PrincipalEntityType.ClrType == typeof(Destination)).DeleteBehavior);
        Assert.Contains(tripDestination.GetIndexes(), index => index.Properties.Select(property => property.Name).SequenceEqual([nameof(TripDestination.DestinationId)]));

        var designTimeTrip = context.GetService<IDesignTimeModel>().Model.FindEntityType(typeof(Trip))!;
        Assert.Equal(
            ["CK_Trip_Dates", "CK_Trip_DayCount", "CK_Trip_PlannedBudget", "CK_Trip_Travelers"],
            designTimeTrip.GetCheckConstraints().Select(constraint => constraint.Name).Order());
    }

    [Fact]
    public void Model_maps_itinerary_planning_columns_and_constraints()
    {
        using var context = CreateContext();

        var item = context.Model.FindEntityType(typeof(ItineraryItem))!;

        Assert.Equal(ValueGenerated.Never, item.FindProperty(nameof(ItineraryItem.Id))!.ValueGenerated);
        Assert.True(item.FindProperty(nameof(ItineraryItem.PlaceId))!.IsNullable);
        Assert.Equal("character varying(120)", item.FindProperty(nameof(ItineraryItem.Title))!.GetColumnType());
        Assert.Equal("character varying(500)", item.FindProperty(nameof(ItineraryItem.Notes))!.GetColumnType());
        Assert.Equal("time without time zone", item.FindProperty(nameof(ItineraryItem.StartTime))!.GetColumnType());
        Assert.Equal("character varying(8)", item.FindProperty(nameof(ItineraryItem.TravelMode))!.GetColumnType());
        Assert.Equal(DeleteBehavior.Restrict, Assert.Single(item.GetForeignKeys(), key => key.PrincipalEntityType.ClrType == typeof(Place)).DeleteBehavior);
        Assert.Equal(
            ["CK_ItineraryItem_Duration", "CK_ItineraryItem_PlaceOrTitle", "CK_ItineraryItem_TravelMode"],
            context.GetService<IDesignTimeModel>().Model.FindEntityType(typeof(ItineraryItem))!.GetCheckConstraints().Select(constraint => constraint.Name).Order());
    }

    [Fact]
    public void Model_maps_budget_columns_and_constraints()
    {
        using var context = CreateContext();

        var trip = context.Model.FindEntityType(typeof(Trip))!;
        var expense = context.Model.FindEntityType(typeof(Expense))!;

        Assert.Equal("numeric(12,2)", trip.FindProperty(nameof(Trip.PlannedBudgetKM))!.GetColumnType());
        Assert.True(trip.FindProperty(nameof(Trip.PlannedBudgetKM))!.IsNullable);
        Assert.Equal(ValueGenerated.Never, expense.FindProperty(nameof(Expense.Id))!.ValueGenerated);
        Assert.Equal("character varying(16)", expense.FindProperty(nameof(Expense.Category))!.GetColumnType());
        Assert.Equal("character varying(120)", expense.FindProperty(nameof(Expense.Description))!.GetColumnType());
        Assert.True(expense.FindProperty(nameof(Expense.Description))!.IsNullable);
        Assert.Equal("CURRENT_TIMESTAMP", expense.FindProperty(nameof(Expense.CreatedAt))!.GetDefaultValueSql());
        // A shorter trip drops days, never money.
        Assert.Equal(
            [(nameof(Expense.TripDayId), false, DeleteBehavior.SetNull), (nameof(Expense.TripId), true, DeleteBehavior.Cascade)],
            expense.GetForeignKeys().Select(key => (key.Properties.Single().Name, key.IsRequired, key.DeleteBehavior)).OrderBy(key => key.Name));
        Assert.Equal(
            ["CK_Expense_Amount", "CK_Expense_Category"],
            context.GetService<IDesignTimeModel>().Model.FindEntityType(typeof(Expense))!.GetCheckConstraints().Select(constraint => constraint.Name).Order());
    }

    [Fact]
    public void Model_maps_share_link_columns_and_constraints()
    {
        using var context = CreateContext();

        var link = context.Model.FindEntityType(typeof(ShareLink))!;

        Assert.Equal(ValueGenerated.Never, link.FindProperty(nameof(ShareLink.Id))!.ValueGenerated);
        Assert.Equal("character varying(22)", link.FindProperty(nameof(ShareLink.Token))!.GetColumnType());
        Assert.Equal("character varying(8)", link.FindProperty(nameof(ShareLink.Permission))!.GetColumnType());
        Assert.Equal("CURRENT_TIMESTAMP", link.FindProperty(nameof(ShareLink.CreatedAt))!.GetDefaultValueSql());
        Assert.Contains(link.GetIndexes(), index => index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual([nameof(ShareLink.Token)]));
        Assert.Contains(link.GetIndexes(), index => index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual([nameof(ShareLink.TripId), nameof(ShareLink.Permission)]));
        Assert.Equal(DeleteBehavior.Cascade, Assert.Single(link.GetForeignKeys()).DeleteBehavior);
        Assert.Equal(
            ["CK_ShareLink_Permission"],
            context.GetService<IDesignTimeModel>().Model.FindEntityType(typeof(ShareLink))!.GetCheckConstraints().Select(constraint => constraint.Name));
    }

    [Fact]
    public void Model_maps_accommodation_columns_and_constraints()
    {
        using var context = CreateContext();

        var accommodation = context.Model.FindEntityType(typeof(Accommodation))!;

        // Set by the seeder, which finds an existing row by its key: the id outlives every edit of the file.
        Assert.Equal(ValueGenerated.Never, accommodation.FindProperty(nameof(Accommodation.Id))!.ValueGenerated);
        Assert.Contains(accommodation.GetIndexes(), index => index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual([nameof(Accommodation.ManualKey)]));
        Assert.Contains(accommodation.GetIndexes(), index => index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual([nameof(Accommodation.ExternalId)]));
        Assert.Equal("geometry (point,4326)", accommodation.FindProperty(nameof(Accommodation.Location))!.GetColumnType());
        Assert.Equal("character varying(16)", accommodation.FindProperty(nameof(Accommodation.Type))!.GetColumnType());
        Assert.Equal("numeric(8,2)", accommodation.FindProperty(nameof(Accommodation.PriceMinKM))!.GetColumnType());
        Assert.Equal("numeric(8,2)", accommodation.FindProperty(nameof(Accommodation.PriceMaxKM))!.GetColumnType());
        Assert.Equal("date", accommodation.FindProperty(nameof(Accommodation.PriceCheckedOn))!.GetColumnType());
        Assert.True(accommodation.FindProperty(nameof(Accommodation.ContactLink))!.IsNullable);
        Assert.True(accommodation.FindProperty(nameof(Accommodation.Phone))!.IsNullable);
        Assert.Equal(
            ["CK_Accommodation_Contact", "CK_Accommodation_Image", "CK_Accommodation_Price", "CK_Accommodation_Type"],
            context.GetService<IDesignTimeModel>().Model.FindEntityType(typeof(Accommodation))!.GetCheckConstraints().Select(constraint => constraint.Name).Order());
    }

    [Fact]
    public void Model_has_no_changes_missing_from_migrations()
    {
        // Some migrations are written by hand, so the snapshot must be kept in step with the model.
        using var context = CreateContext();

        Assert.False(context.Database.HasPendingModelChanges());
    }

    private static ApplicationDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql("Host=localhost;Database=travelplanner", options => options.UseNetTopologySuite())
            .Options;

        return new ApplicationDbContext(options);
    }
}
