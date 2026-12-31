using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using TravelPlanner.Api.Domain.Entities;

namespace TravelPlanner.Api.Infrastructure.Persistence;

public sealed class ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Destination> Destinations => Set<Destination>();
    public DbSet<DestinationTranslation> DestinationTranslations => Set<DestinationTranslation>();
    public DbSet<DestinationPlace> DestinationPlaces => Set<DestinationPlace>();
    public DbSet<PlacesImportState> PlacesImportStates => Set<PlacesImportState>();
    public DbSet<OverpassRequestState> OverpassRequestStates => Set<OverpassRequestState>();
    public DbSet<Place> Places => Set<Place>();
    public DbSet<Trip> Trips => Set<Trip>();
    public DbSet<TripDay> TripDays => Set<TripDay>();
    public DbSet<TripDestination> TripDestinations => Set<TripDestination>();
    public DbSet<ItineraryItem> ItineraryItems => Set<ItineraryItem>();
    public DbSet<Expense> Expenses => Set<Expense>();
    public DbSet<ShareLink> ShareLinks => Set<ShareLink>();
    public DbSet<Accommodation> Accommodations => Set<Accommodation>();
    public DbSet<WeatherSnapshot> WeatherSnapshots => Set<WeatherSnapshot>();
    public DbSet<SavedPlace> SavedPlaces => Set<SavedPlace>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasPostgresExtension("postgis");
        modelBuilder.HasPostgresExtension("unaccent");
        modelBuilder.HasPostgresExtension("pg_trgm");

        modelBuilder.Entity<User>(entity =>
        {
            entity.ToTable("User");
            entity.Property(user => user.Email).IsRequired();
            entity.Property(user => user.PasswordHash).IsRequired();
            entity.Property(user => user.DisplayName).IsRequired();
            entity.Property(user => user.Preferences).HasColumnType("text[]");
            entity.HasIndex(user => user.Email).IsUnique();
        });

        modelBuilder.Entity<Destination>(entity =>
        {
            entity.ToTable("Destination");
            entity.Property(destination => destination.Name).IsRequired();
            entity.Property(destination => destination.Slug).IsRequired().HasMaxLength(180);
            entity.Property(destination => destination.Type).IsRequired().HasMaxLength(16);
            entity.Property(destination => destination.Source).IsRequired().HasMaxLength(16);
            entity.Property(destination => destination.ExternalId).HasMaxLength(32);
            entity.Property(destination => destination.Region).IsRequired();
            entity.Property(destination => destination.Description).IsRequired();
            entity.Property(destination => destination.DescriptionLanguage).HasMaxLength(8);
            entity.Property(destination => destination.BestTimeToVisit).IsRequired();
            entity.Property(destination => destination.BudgetTier).IsRequired().HasMaxLength(16);
            entity.Property(destination => destination.SuggestedStayMinDays).IsRequired();
            entity.Property(destination => destination.SuggestedStayMaxDays).IsRequired();
            entity.Property(destination => destination.IsRecommendationEligible).HasDefaultValue(true);
            ConfigureStringList(entity.Property(destination => destination.BestSeasons));
            ConfigureStringList(entity.Property(destination => destination.Tags));
            ConfigureStringList(entity.Property(destination => destination.ManualOverrideFields));
            ConfigureStringList(entity.Property(destination => destination.DailyBudgetExcludes));
            entity.Property(destination => destination.BestMonths).HasColumnType("integer[]")
                .Metadata.SetValueComparer(new ValueComparer<List<int>>(
                    (left, right) => left!.SequenceEqual(right!),
                    values => values.Aggregate(0, HashCode.Combine),
                    values => values.ToList()));
            foreach (var amount in new[] { nameof(Destination.DailyBudgetMinKm), nameof(Destination.DailyBudgetMaxKm),
                         nameof(Destination.DailyMealsMinKm), nameof(Destination.DailyMealsMaxKm),
                         nameof(Destination.DailyAdmissionsMinKm), nameof(Destination.DailyAdmissionsMaxKm) })
                entity.Property(amount).HasPrecision(8, 2);
            entity.HasIndex(destination => destination.ExternalId).IsUnique().HasFilter("\"ExternalId\" IS NOT NULL");
            entity.HasIndex(destination => destination.Slug).IsUnique();
            entity.HasIndex(destination => destination.Name).HasMethod("gin").HasOperators("gin_trgm_ops");
            // Curated content is not seeded here: CuratedDestinationsSeeder writes it from SeedData/curated-destinations.
        });

        modelBuilder.Entity<DestinationTranslation>(entity =>
        {
            entity.ToTable("DestinationTranslation");
            entity.Property(translation => translation.LanguageCode).IsRequired().HasMaxLength(2);
            entity.Property(translation => translation.Description).IsRequired();
            entity.Property(translation => translation.BestTimeToVisit).IsRequired();
            entity.HasIndex(translation => new { translation.DestinationId, translation.LanguageCode }).IsUnique();
            entity.HasOne(translation => translation.Destination).WithMany(destination => destination.Translations)
                .HasForeignKey(translation => translation.DestinationId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Place>(entity =>
        {
            entity.ToTable("Place");
            entity.Property(place => place.Name).IsRequired();
            entity.Property(place => place.Category).IsRequired();
            entity.Property(place => place.Location).HasColumnType("geometry (point,4326)");
            entity.Property(place => place.Source).IsRequired();
            ConfigureStringList(entity.Property(place => place.ManualOverrideFields));
            entity.HasIndex(place => place.ExternalId).IsUnique().HasFilter("\"ExternalId\" IS NOT NULL");
            entity.HasIndex(place => place.ManualKey).IsUnique().HasFilter("\"ManualKey\" IS NOT NULL");
        });

        modelBuilder.Entity<DestinationPlace>(entity =>
        {
            entity.ToTable("DestinationPlace");
            entity.HasKey(link => new { link.DestinationId, link.PlaceId });
            entity.HasOne(link => link.Destination).WithMany(destination => destination.PlaceLinks)
                .HasForeignKey(link => link.DestinationId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(link => link.Place).WithMany(place => place.DestinationLinks)
                .HasForeignKey(link => link.PlaceId).OnDelete(DeleteBehavior.Cascade);
        });
        modelBuilder.Entity<PlacesImportState>(entity =>
        {
            entity.ToTable("PlacesImportState");
            entity.HasKey(state => state.DestinationId);
            entity.HasOne<Destination>().WithOne().HasForeignKey<PlacesImportState>(state => state.DestinationId)
                .OnDelete(DeleteBehavior.Cascade);
        });
        modelBuilder.Entity<OverpassRequestState>(entity =>
        {
            entity.ToTable("OverpassRequestState");
            entity.HasKey(state => state.Id);
            entity.Property(state => state.Id).ValueGeneratedNever();
        });

        modelBuilder.Entity<Trip>(entity =>
        {
            entity.ToTable("Trip", table =>
            {
                table.HasCheckConstraint("CK_Trip_DayCount", $"\"DayCount\" BETWEEN 1 AND {Trip.MaxDays}");
                table.HasCheckConstraint("CK_Trip_Travelers", $"\"Travelers\" BETWEEN 1 AND {Trip.MaxTravelers}");
                table.HasCheckConstraint("CK_Trip_PlannedBudget", $"\"PlannedBudgetKM\" > 0 AND \"PlannedBudgetKM\" <= {Trip.MaxPlannedBudgetKm:0}");
                table.HasCheckConstraint(
                    "CK_Trip_Dates",
                    "(\"StartDate\" IS NULL AND \"EndDate\" IS NULL) OR (\"StartDate\" IS NOT NULL AND \"EndDate\" IS NOT NULL AND \"EndDate\" = \"StartDate\" + (\"DayCount\" - 1))");
            });
            // Ids are set by the domain; without this EF would treat a new day added to a tracked trip as existing.
            entity.Property(trip => trip.Id).ValueGeneratedNever();
            entity.Property(trip => trip.Title).IsRequired().HasMaxLength(Trip.MaxTitleLength);
            entity.Property(trip => trip.PlannedBudgetKM).HasPrecision(12, 2);
            entity.Property(trip => trip.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.Property(trip => trip.UpdatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasOne(trip => trip.User).WithMany(user => user.Trips)
                .HasForeignKey(trip => trip.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<TripDestination>(entity =>
        {
            entity.ToTable("TripDestination");
            entity.HasKey(link => new { link.TripId, link.DestinationId });
            entity.HasOne(link => link.Trip).WithMany(trip => trip.Destinations)
                .HasForeignKey(link => link.TripId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(link => link.Destination).WithMany()
                .HasForeignKey(link => link.DestinationId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<TripDay>(entity =>
        {
            entity.ToTable("TripDay");
            entity.Property(day => day.Id).ValueGeneratedNever();
            entity.HasIndex(day => new { day.TripId, day.DayNumber }).IsUnique();
            entity.HasOne(day => day.Trip).WithMany(trip => trip.Days)
                .HasForeignKey(day => day.TripId).OnDelete(DeleteBehavior.Cascade);
            // Safe to restrict: the seeder hides an accommodation that has left its file and never deletes it.
            entity.HasOne(day => day.Accommodation).WithMany()
                .HasForeignKey(day => day.AccommodationId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<ItineraryItem>(entity =>
        {
            entity.ToTable("ItineraryItem", table =>
            {
                table.HasCheckConstraint("CK_ItineraryItem_PlaceOrTitle", "(\"PlaceId\" IS NULL) <> (\"Title\" IS NULL)");
                table.HasCheckConstraint(
                    "CK_ItineraryItem_Duration",
                    $"\"DurationMinutes\" BETWEEN {ItineraryItem.MinDurationMinutes} AND {ItineraryItem.MaxDurationMinutes}");
                table.HasCheckConstraint(
                    "CK_ItineraryItem_TravelMode",
                    "\"TravelMode\" IS NULL OR (\"TravelMode\" IN ('walk', 'drive') AND \"PlaceId\" IS NOT NULL)");
            });
            // Set by the domain, as on Trip: otherwise an item added to a tracked day is saved as an update of a missing row.
            entity.Property(item => item.Id).ValueGeneratedNever();
            entity.Property(item => item.Title).HasMaxLength(ItineraryItem.MaxTitleLength);
            entity.Property(item => item.Notes).HasMaxLength(ItineraryItem.MaxNotesLength);
            entity.Property(item => item.TravelMode).HasMaxLength(8).HasConversion(
                mode => mode == TravelMode.Walk ? "walk" : "drive",
                name => name == "walk" ? TravelMode.Walk : TravelMode.Drive);
            // Not unique: swapping two items in one save would break a unique index half-way. Trip keeps 0..n-1.
            entity.HasIndex(item => new { item.TripDayId, item.Order });
            entity.HasOne(item => item.TripDay).WithMany(day => day.ItineraryItems)
                .HasForeignKey(item => item.TripDayId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(item => item.Place).WithMany(place => place.ItineraryItems)
                .HasForeignKey(item => item.PlaceId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Expense>(entity =>
        {
            entity.ToTable("Expense", table =>
            {
                table.HasCheckConstraint("CK_Expense_Amount", $"\"AmountKM\" > 0 AND \"AmountKM\" <= {Expense.MaxAmountKm:0}");
                table.HasCheckConstraint(
                    "CK_Expense_Category",
                    $"\"Category\" IN ({string.Join(", ", ExpenseCategories.All.Select(category => $"'{ExpenseCategories.NameOf(category)}'"))})");
            });
            // Set by the domain, as on Trip.
            entity.Property(expense => expense.Id).ValueGeneratedNever();
            entity.Property(expense => expense.Category).HasMaxLength(16).HasConversion(
                category => ExpenseCategories.NameOf(category),
                name => ParseCategory(name));
            entity.Property(expense => expense.AmountKM).HasPrecision(18, 2);
            entity.Property(expense => expense.Description).HasMaxLength(Expense.MaxDescriptionLength);
            entity.Property(expense => expense.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasOne(expense => expense.Trip).WithMany(trip => trip.Expenses)
                .HasForeignKey(expense => expense.TripId).OnDelete(DeleteBehavior.Cascade);
            // A trip made shorter deletes days, never the money spent on them.
            entity.HasOne(expense => expense.TripDay).WithMany()
                .HasForeignKey(expense => expense.TripDayId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<ShareLink>(entity =>
        {
            entity.ToTable("ShareLink", table =>
                table.HasCheckConstraint("CK_ShareLink_Permission", "\"Permission\" IN ('read', 'edit')"));
            // Set by the domain, as on Trip.
            entity.Property(link => link.Id).ValueGeneratedNever();
            entity.Property(link => link.Token).IsRequired().HasMaxLength(ShareLink.TokenLength);
            entity.Property(link => link.Permission).HasMaxLength(8).HasConversion(
                permission => permission == ShareLinkPermission.Read ? "read" : "edit",
                name => name == "read" ? ShareLinkPermission.Read : ShareLinkPermission.Edit);
            entity.Property(link => link.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP");
            entity.HasIndex(link => link.Token).IsUnique();
            // One link per permission: two requests at once must not leave two of them.
            entity.HasIndex(link => new { link.TripId, link.Permission }).IsUnique();
            entity.HasOne(link => link.Trip).WithMany()
                .HasForeignKey(link => link.TripId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Accommodation>(entity =>
        {
            entity.ToTable("Accommodation", table =>
            {
                table.HasCheckConstraint(
                    "CK_Accommodation_Type",
                    $"\"Type\" IN ({string.Join(", ", AccommodationTypes.All.Select(type => $"'{AccommodationTypes.NameOf(type)}'"))})");
                table.HasCheckConstraint(
                    "CK_Accommodation_Price",
                    $"\"PriceMinKM\" > 0 AND \"PriceMaxKM\" >= \"PriceMinKM\" AND \"PriceMaxKM\" <= {Accommodation.MaxPriceKm:0}");
                table.HasCheckConstraint("CK_Accommodation_Contact", "\"ContactLink\" IS NOT NULL OR \"Phone\" IS NOT NULL");
                // A photo comes with its credit and its description, or not at all.
                table.HasCheckConstraint(
                    "CK_Accommodation_Image",
                    "num_nonnulls(\"ImageUrl\", \"ImageAuthor\", \"ImageLicense\", \"ImageSourceUrl\", \"ImageAltBs\", \"ImageAltEn\") IN (0, 6)");
            });
            // Set by the seeder, which also finds existing rows by ManualKey.
            entity.Property(accommodation => accommodation.Id).ValueGeneratedNever();
            entity.Property(accommodation => accommodation.ManualKey).IsRequired().HasMaxLength(Accommodation.MaxKeyLength);
            entity.Property(accommodation => accommodation.Source).IsRequired().HasMaxLength(16);
            entity.Property(accommodation => accommodation.ExternalId).HasMaxLength(Accommodation.MaxExternalIdLength);
            entity.Property(accommodation => accommodation.Name).IsRequired().HasMaxLength(Accommodation.MaxNameLength);
            entity.Property(accommodation => accommodation.Type).HasMaxLength(16).HasConversion(
                type => AccommodationTypes.NameOf(type),
                name => ParseAccommodationType(name));
            entity.Property(accommodation => accommodation.Location).HasColumnType("geometry (point,4326)");
            entity.Property(accommodation => accommodation.Address).IsRequired().HasMaxLength(Accommodation.MaxAddressLength);
            entity.Property(accommodation => accommodation.DescriptionBs).IsRequired().HasMaxLength(Accommodation.MaxDescriptionLength);
            entity.Property(accommodation => accommodation.DescriptionEn).IsRequired().HasMaxLength(Accommodation.MaxDescriptionLength);
            entity.Property(accommodation => accommodation.PriceMinKM).HasPrecision(8, 2);
            entity.Property(accommodation => accommodation.PriceMaxKM).HasPrecision(8, 2);
            entity.Property(accommodation => accommodation.PriceSourceUrl).IsRequired();
            entity.Property(accommodation => accommodation.Phone).HasMaxLength(Accommodation.MaxPhoneLength);
            entity.HasIndex(accommodation => accommodation.ManualKey).IsUnique();
            entity.HasIndex(accommodation => accommodation.ExternalId).IsUnique().HasFilter("\"ExternalId\" IS NOT NULL");
            entity.HasOne(accommodation => accommodation.Destination).WithMany(destination => destination.Accommodations)
                .HasForeignKey(accommodation => accommodation.DestinationId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<WeatherSnapshot>(entity =>
        {
            // The constraints already exist: migration ExpandWeatherSnapshotsForCoordinateCache adds them.
            entity.ToTable("WeatherSnapshot", table =>
            {
                table.HasCheckConstraint("CK_WeatherSnapshot_Latitude", "\"Latitude\" BETWEEN -90 AND 90");
                table.HasCheckConstraint("CK_WeatherSnapshot_Longitude", "\"Longitude\" BETWEEN -180 AND 180");
            });
            entity.Property(snapshot => snapshot.Latitude).HasPrecision(6, 4);
            entity.Property(snapshot => snapshot.Longitude).HasPrecision(7, 4);
            entity.Property(snapshot => snapshot.SnapshotType).IsRequired().HasMaxLength(16);
            entity.Property(snapshot => snapshot.PeriodKey).IsRequired().HasMaxLength(32);
            entity.Property(snapshot => snapshot.RawData).IsRequired().HasColumnType("jsonb");
            entity.HasIndex(snapshot => new { snapshot.SnapshotType, snapshot.Latitude, snapshot.Longitude, snapshot.PeriodKey }).IsUnique();
            entity.HasOne(snapshot => snapshot.Destination).WithMany(destination => destination.WeatherSnapshots)
                .HasForeignKey(snapshot => snapshot.DestinationId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<SavedPlace>(entity =>
        {
            entity.ToTable("SavedPlace", table => table.HasCheckConstraint(
                "CK_SavedPlace_ExactlyOneTarget",
                "(\"DestinationId\" IS NOT NULL AND \"PlaceId\" IS NULL) OR (\"DestinationId\" IS NULL AND \"PlaceId\" IS NOT NULL)"));
            entity.Property(savedPlace => savedPlace.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP").ValueGeneratedOnAdd();
            entity.HasIndex(savedPlace => new { savedPlace.UserId, savedPlace.DestinationId }).IsUnique()
                .HasFilter("\"DestinationId\" IS NOT NULL");
            entity.HasIndex(savedPlace => new { savedPlace.UserId, savedPlace.PlaceId }).IsUnique()
                .HasFilter("\"PlaceId\" IS NOT NULL");
            entity.HasOne(savedPlace => savedPlace.User).WithMany(user => user.SavedPlaces)
                .HasForeignKey(savedPlace => savedPlace.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(savedPlace => savedPlace.Destination).WithMany(destination => destination.SavedPlaces)
                .HasForeignKey(savedPlace => savedPlace.DestinationId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(savedPlace => savedPlace.Place).WithMany(place => place.SavedPlaces)
                .HasForeignKey(savedPlace => savedPlace.PlaceId).OnDelete(DeleteBehavior.Restrict);
        });
    }

    private static AccommodationType ParseAccommodationType(string name) =>
        AccommodationTypes.TryParse(name, out var type)
            ? type
            : throw new InvalidOperationException($"Unknown accommodation type in the database: {name}.");

    private static ExpenseCategory ParseCategory(string name) =>
        ExpenseCategories.TryParse(name, out var category)
            ? category
            : throw new InvalidOperationException($"Unknown expense category '{name}'.");

    private static void ConfigureStringList(PropertyBuilder<List<string>> property)
    {
        property.HasColumnType("text[]");
        property.Metadata.SetValueComparer(new ValueComparer<List<string>>(
            (left, right) => left!.SequenceEqual(right!),
            values => values.Aggregate(0, (hash, value) => HashCode.Combine(hash, value.GetHashCode(StringComparison.Ordinal))),
            values => values.ToList()));
    }
}
