using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using TravelPlanner.Api.Infrastructure.Persistence;

#nullable disable

namespace TravelPlanner.Api.Migrations;

/// <summary>
/// Curated destinations move from the EF model (HasData) to SeedData/curated-destinations, written on startup by
/// CuratedDestinationsSeeder. Their rows are kept on purpose: earlier migrations still insert them into a new
/// database, and the seeder updates them by slug. This migration only adds what the curated layer now carries:
/// best months, a recommended stay, a daily budget in KM, the photo's licence URL and its alt text per language.
/// </summary>
[DbContext(typeof(ApplicationDbContext))]
[Migration("20261222140000_AddCuratedDestinationDetails")]
public sealed class AddCuratedDestinationDetails : Migration
{
    private static readonly string[] Amounts =
    [
        "DailyAdmissionsMaxKm", "DailyAdmissionsMinKm", "DailyBudgetMaxKm", "DailyBudgetMinKm", "DailyMealsMaxKm", "DailyMealsMinKm"
    ];

    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<List<int>>(
            name: "BestMonths", table: "Destination", type: "integer[]", nullable: false, defaultValueSql: "'{}'");
        migrationBuilder.AddColumn<List<string>>(
            name: "DailyBudgetExcludes", table: "Destination", type: "text[]", nullable: false, defaultValueSql: "'{}'");
        foreach (var amount in Amounts)
            migrationBuilder.AddColumn<decimal>(
                name: amount, table: "Destination", type: "numeric(8,2)", precision: 8, scale: 2, nullable: true);
        migrationBuilder.AddColumn<string>(name: "ImageLicenseUrl", table: "Destination", type: "text", nullable: true);
        migrationBuilder.AddColumn<int>(name: "SuggestedStayRecommendedDays", table: "Destination", type: "integer", nullable: true);
        migrationBuilder.AddColumn<string>(name: "ImageAlt", table: "DestinationTranslation", type: "text", nullable: true);

        // The defaults above only fill existing rows; the model has none, like the other array columns.
        migrationBuilder.Sql("""
            ALTER TABLE "Destination" ALTER COLUMN "BestMonths" DROP DEFAULT;
            ALTER TABLE "Destination" ALTER COLUMN "DailyBudgetExcludes" DROP DEFAULT;
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(name: "ImageAlt", table: "DestinationTranslation");
        migrationBuilder.DropColumn(name: "SuggestedStayRecommendedDays", table: "Destination");
        migrationBuilder.DropColumn(name: "ImageLicenseUrl", table: "Destination");
        foreach (var amount in Amounts)
            migrationBuilder.DropColumn(name: amount, table: "Destination");
        migrationBuilder.DropColumn(name: "DailyBudgetExcludes", table: "Destination");
        migrationBuilder.DropColumn(name: "BestMonths", table: "Destination");
    }
}
