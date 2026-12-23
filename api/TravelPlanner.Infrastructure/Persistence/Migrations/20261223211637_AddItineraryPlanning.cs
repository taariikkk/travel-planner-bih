using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TravelPlanner.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddItineraryPlanning : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_ItineraryItem_TripDayId_Order",
                table: "ItineraryItem");

            migrationBuilder.AlterColumn<Guid>(
                name: "PlaceId",
                table: "ItineraryItem",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AlterColumn<string>(
                name: "Notes",
                table: "ItineraryItem",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "text",
                oldNullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DurationMinutes",
                table: "ItineraryItem",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<TimeOnly>(
                name: "StartTime",
                table: "ItineraryItem",
                type: "time without time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Title",
                table: "ItineraryItem",
                type: "character varying(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TravelMode",
                table: "ItineraryItem",
                type: "character varying(8)",
                maxLength: 8,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_ItineraryItem_TripDayId_Order",
                table: "ItineraryItem",
                columns: new[] { "TripDayId", "Order" });

            migrationBuilder.AddCheckConstraint(
                name: "CK_ItineraryItem_Duration",
                table: "ItineraryItem",
                sql: "\"DurationMinutes\" BETWEEN 5 AND 720");

            migrationBuilder.AddCheckConstraint(
                name: "CK_ItineraryItem_PlaceOrTitle",
                table: "ItineraryItem",
                sql: "(\"PlaceId\" IS NULL) <> (\"Title\" IS NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_ItineraryItem_TravelMode",
                table: "ItineraryItem",
                sql: "\"TravelMode\" IS NULL OR (\"TravelMode\" IN ('walk', 'drive') AND \"PlaceId\" IS NOT NULL)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // The old schema has no free items and one row per position, so going back drops the former
            // and renumbers what is left.
            migrationBuilder.Sql("""
                DELETE FROM "ItineraryItem" WHERE "PlaceId" IS NULL;
                UPDATE "ItineraryItem" AS item
                SET "Order" = ranked.position
                FROM (
                    SELECT "Id", ROW_NUMBER() OVER (PARTITION BY "TripDayId" ORDER BY "Order", "Id") - 1 AS position
                    FROM "ItineraryItem") AS ranked
                WHERE item."Id" = ranked."Id";
                """);

            migrationBuilder.DropIndex(
                name: "IX_ItineraryItem_TripDayId_Order",
                table: "ItineraryItem");

            migrationBuilder.DropCheckConstraint(
                name: "CK_ItineraryItem_Duration",
                table: "ItineraryItem");

            migrationBuilder.DropCheckConstraint(
                name: "CK_ItineraryItem_PlaceOrTitle",
                table: "ItineraryItem");

            migrationBuilder.DropCheckConstraint(
                name: "CK_ItineraryItem_TravelMode",
                table: "ItineraryItem");

            migrationBuilder.DropColumn(
                name: "DurationMinutes",
                table: "ItineraryItem");

            migrationBuilder.DropColumn(
                name: "StartTime",
                table: "ItineraryItem");

            migrationBuilder.DropColumn(
                name: "Title",
                table: "ItineraryItem");

            migrationBuilder.DropColumn(
                name: "TravelMode",
                table: "ItineraryItem");

            migrationBuilder.AlterColumn<Guid>(
                name: "PlaceId",
                table: "ItineraryItem",
                type: "uuid",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"),
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "Notes",
                table: "ItineraryItem",
                type: "text",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "character varying(500)",
                oldMaxLength: 500,
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_ItineraryItem_TripDayId_Order",
                table: "ItineraryItem",
                columns: new[] { "TripDayId", "Order" },
                unique: true);
        }
    }
}
