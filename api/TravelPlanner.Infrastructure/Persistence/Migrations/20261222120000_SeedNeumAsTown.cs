using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using TravelPlanner.Api.Infrastructure.Persistence;

#nullable disable

namespace TravelPlanner.Api.Migrations;

/// <summary>
/// Curated Neum is a town (Wikidata P31 "border city", Q902814), not "ostalo": the sea stays in its tags.
/// </summary>
[DbContext(typeof(ApplicationDbContext))]
[Migration("20261222120000_SeedNeumAsTown")]
public sealed class SeedNeumAsTown : Migration
{
    private static readonly Guid Neum = new("1a0a0001-0000-4000-8000-000000000004");

    protected override void Up(MigrationBuilder migrationBuilder) => UpdateType(migrationBuilder, "grad");

    protected override void Down(MigrationBuilder migrationBuilder) => UpdateType(migrationBuilder, "ostalo");

    // Column types are explicit: a hand-written migration has no target model to read them from.
    private static void UpdateType(MigrationBuilder migrationBuilder, string type) =>
        migrationBuilder.UpdateData("Destination",
            keyColumns: ["Id"], keyColumnTypes: ["uuid"], keyValues: [Neum],
            columns: ["Type"], columnTypes: ["character varying(16)"], values: [type]);
}
