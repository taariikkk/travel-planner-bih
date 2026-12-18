using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using TravelPlanner.Api.Infrastructure.Persistence;

#nullable disable

namespace TravelPlanner.Api.Migrations;

/// <summary>
/// Every destination's region is its BiH entity (Wikidata:Regions), so the region filter has one level.
/// </summary>
[DbContext(typeof(ApplicationDbContext))]
[Migration("20261218120000_UseEntityRegions")]
public sealed class UseEntityRegions : Migration
{
    private static readonly (string Id, string Entity, string Previous)[] CuratedRegions =
    [
        ("1a0a0001-0000-4000-8000-000000000001", "Federacija BiH", "Centralna Bosna"),     // Sarajevo
        ("1a0a0001-0000-4000-8000-000000000002", "Federacija BiH", "Hercegovina"),         // Mostar
        ("1a0a0001-0000-4000-8000-000000000003", "Republika Srpska", "Hercegovina"),       // Trebinje
        ("1a0a0001-0000-4000-8000-000000000004", "Federacija BiH", "Hercegovina"),         // Neum
        ("1a0a0001-0000-4000-8000-000000000005", "Republika Srpska", "Istočno Sarajevo"),  // Jahorina
        ("1a0a0001-0000-4000-8000-000000000006", "Federacija BiH", "Sarajevski kanton"),   // Bjelašnica
        ("1a0a0001-0000-4000-8000-000000000008", "Federacija BiH", "Centralna Bosna"),     // Travnik
        ("1a0a0001-0000-4000-8000-000000000009", "Federacija BiH", "Hercegovina"),         // Počitelj
        ("1a0a0001-0000-4000-8000-000000000010", "Republika Srpska", "Istočna Bosna"),     // Višegrad
        ("1a0a0001-0000-4000-8000-000000000011", "Federacija BiH", "Centralna Bosna")      // Jajce
    ];

    protected override void Up(MigrationBuilder migrationBuilder)
    {
        foreach (var (id, entity, _) in CuratedRegions)
            UpdateRegion(migrationBuilder, id, entity);

        // Imported rows hold a Wikidata label (or nothing): clear it so the next refresh stores the entity.
        migrationBuilder.Sql("""
            UPDATE "Destination"
            SET "Region" = ''
            WHERE lower("Source") = 'wikidata'
              AND "Region" NOT IN ('Federacija BiH', 'Republika Srpska', 'Brčko distrikt');
            """);
    }

    // Cleared imported regions are not restored: a refresh fills them again.
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        foreach (var (id, _, previous) in CuratedRegions)
            UpdateRegion(migrationBuilder, id, previous);
    }

    // Column types are explicit: a hand-written migration has no target model to read them from.
    private static void UpdateRegion(MigrationBuilder migrationBuilder, string id, string region) =>
        migrationBuilder.UpdateData("Destination",
            keyColumns: ["Id"], keyColumnTypes: ["uuid"], keyValues: new object?[] { new Guid(id) },
            columns: ["Region"], columnTypes: ["text"], values: new object?[] { region });
}
