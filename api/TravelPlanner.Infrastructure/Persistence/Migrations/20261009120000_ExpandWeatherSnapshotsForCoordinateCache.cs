using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using TravelPlanner.Api.Infrastructure.Persistence;

#nullable disable

namespace TravelPlanner.Api.Migrations;

[DbContext(typeof(ApplicationDbContext))]
[Migration("20261009120000_ExpandWeatherSnapshotsForCoordinateCache")]
public sealed class ExpandWeatherSnapshotsForCoordinateCache : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey(
            name: "FK_WeatherSnapshot_Destination_DestinationId",
            table: "WeatherSnapshot");

        migrationBuilder.AlterColumn<Guid>(
            name: "DestinationId",
            table: "WeatherSnapshot",
            type: "uuid",
            nullable: true,
            oldClrType: typeof(Guid),
            oldType: "uuid");

        migrationBuilder.AddColumn<DateTimeOffset>(
            name: "ExpiresAt",
            table: "WeatherSnapshot",
            type: "timestamp with time zone",
            nullable: true);

        migrationBuilder.AddColumn<decimal>(
            name: "Latitude",
            table: "WeatherSnapshot",
            type: "numeric(6,4)",
            precision: 6,
            scale: 4,
            nullable: true);

        migrationBuilder.AddColumn<decimal>(
            name: "Longitude",
            table: "WeatherSnapshot",
            type: "numeric(7,4)",
            precision: 7,
            scale: 4,
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "PeriodKey",
            table: "WeatherSnapshot",
            type: "character varying(32)",
            maxLength: 32,
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "SnapshotType",
            table: "WeatherSnapshot",
            type: "character varying(16)",
            maxLength: 16,
            nullable: true);

        migrationBuilder.Sql("""
            UPDATE "WeatherSnapshot" AS snapshot
            SET "Latitude" = ROUND(COALESCE(destination."Latitude", 0)::numeric, 4),
                "Longitude" = ROUND(COALESCE(destination."Longitude", 0)::numeric, 4),
                "SnapshotType" = 'legacy',
                "PeriodKey" = 'legacy-' || SUBSTRING(MD5(snapshot."Id"::text), 1, 16),
                "ExpiresAt" = snapshot."FetchedAt"
            FROM "Destination" AS destination
            WHERE snapshot."DestinationId" = destination."Id";

            UPDATE "WeatherSnapshot"
            SET "Latitude" = COALESCE("Latitude", 0),
                "Longitude" = COALESCE("Longitude", 0),
                "SnapshotType" = COALESCE("SnapshotType", 'legacy'),
                "PeriodKey" = COALESCE("PeriodKey", 'legacy-' || SUBSTRING(MD5("Id"::text), 1, 16)),
                "ExpiresAt" = COALESCE("ExpiresAt", "FetchedAt");

            ALTER TABLE "WeatherSnapshot"
            ALTER COLUMN "RawData" TYPE jsonb
            USING CASE WHEN BTRIM("RawData") = '' THEN '{}'::jsonb ELSE "RawData"::jsonb END;
            """);

        migrationBuilder.AlterColumn<DateTimeOffset>(
            name: "ExpiresAt",
            table: "WeatherSnapshot",
            type: "timestamp with time zone",
            nullable: false,
            oldClrType: typeof(DateTimeOffset),
            oldType: "timestamp with time zone",
            oldNullable: true);

        migrationBuilder.AlterColumn<decimal>(
            name: "Latitude",
            table: "WeatherSnapshot",
            type: "numeric(6,4)",
            precision: 6,
            scale: 4,
            nullable: false,
            oldClrType: typeof(decimal),
            oldType: "numeric(6,4)",
            oldPrecision: 6,
            oldScale: 4,
            oldNullable: true);

        migrationBuilder.AlterColumn<decimal>(
            name: "Longitude",
            table: "WeatherSnapshot",
            type: "numeric(7,4)",
            precision: 7,
            scale: 4,
            nullable: false,
            oldClrType: typeof(decimal),
            oldType: "numeric(7,4)",
            oldPrecision: 7,
            oldScale: 4,
            oldNullable: true);

        migrationBuilder.AlterColumn<string>(
            name: "PeriodKey",
            table: "WeatherSnapshot",
            type: "character varying(32)",
            maxLength: 32,
            nullable: false,
            oldClrType: typeof(string),
            oldType: "character varying(32)",
            oldMaxLength: 32,
            oldNullable: true);

        migrationBuilder.AlterColumn<string>(
            name: "SnapshotType",
            table: "WeatherSnapshot",
            type: "character varying(16)",
            maxLength: 16,
            nullable: false,
            oldClrType: typeof(string),
            oldType: "character varying(16)",
            oldMaxLength: 16,
            oldNullable: true);

        migrationBuilder.AddCheckConstraint(
            name: "CK_WeatherSnapshot_Latitude",
            table: "WeatherSnapshot",
            sql: "\"Latitude\" BETWEEN -90 AND 90");

        migrationBuilder.AddCheckConstraint(
            name: "CK_WeatherSnapshot_Longitude",
            table: "WeatherSnapshot",
            sql: "\"Longitude\" BETWEEN -180 AND 180");

        migrationBuilder.CreateIndex(
            name: "IX_WeatherSnapshot_SnapshotType_Latitude_Longitude_PeriodKey",
            table: "WeatherSnapshot",
            columns: new[] { "SnapshotType", "Latitude", "Longitude", "PeriodKey" },
            unique: true);

        migrationBuilder.AddForeignKey(
            name: "FK_WeatherSnapshot_Destination_DestinationId",
            table: "WeatherSnapshot",
            column: "DestinationId",
            principalTable: "Destination",
            principalColumn: "Id",
            onDelete: ReferentialAction.SetNull);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey(
            name: "FK_WeatherSnapshot_Destination_DestinationId",
            table: "WeatherSnapshot");

        migrationBuilder.DropIndex(
            name: "IX_WeatherSnapshot_SnapshotType_Latitude_Longitude_PeriodKey",
            table: "WeatherSnapshot");

        migrationBuilder.DropCheckConstraint(name: "CK_WeatherSnapshot_Latitude", table: "WeatherSnapshot");
        migrationBuilder.DropCheckConstraint(name: "CK_WeatherSnapshot_Longitude", table: "WeatherSnapshot");

        migrationBuilder.Sql("""
            DELETE FROM "WeatherSnapshot" WHERE "DestinationId" IS NULL;
            ALTER TABLE "WeatherSnapshot"
            ALTER COLUMN "RawData" TYPE text USING "RawData"::text;
            """);

        migrationBuilder.DropColumn(name: "ExpiresAt", table: "WeatherSnapshot");
        migrationBuilder.DropColumn(name: "Latitude", table: "WeatherSnapshot");
        migrationBuilder.DropColumn(name: "Longitude", table: "WeatherSnapshot");
        migrationBuilder.DropColumn(name: "PeriodKey", table: "WeatherSnapshot");
        migrationBuilder.DropColumn(name: "SnapshotType", table: "WeatherSnapshot");

        migrationBuilder.AlterColumn<Guid>(
            name: "DestinationId",
            table: "WeatherSnapshot",
            type: "uuid",
            nullable: false,
            oldClrType: typeof(Guid),
            oldType: "uuid",
            oldNullable: true);

        migrationBuilder.AddForeignKey(
            name: "FK_WeatherSnapshot_Destination_DestinationId",
            table: "WeatherSnapshot",
            column: "DestinationId",
            principalTable: "Destination",
            principalColumn: "Id",
            onDelete: ReferentialAction.Cascade);
    }
}
