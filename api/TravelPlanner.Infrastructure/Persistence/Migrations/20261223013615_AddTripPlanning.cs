using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TravelPlanner.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddTripPlanning : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Trip_User_UserId",
                table: "Trip");

            migrationBuilder.AlterColumn<DateOnly>(
                name: "Date",
                table: "TripDay",
                type: "date",
                nullable: true,
                oldClrType: typeof(DateOnly),
                oldType: "date");

            migrationBuilder.AlterColumn<string>(
                name: "Title",
                table: "Trip",
                type: "character varying(100)",
                maxLength: 100,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "text");

            migrationBuilder.AlterColumn<DateOnly>(
                name: "StartDate",
                table: "Trip",
                type: "date",
                nullable: true,
                oldClrType: typeof(DateOnly),
                oldType: "date");

            migrationBuilder.AlterColumn<DateOnly>(
                name: "EndDate",
                table: "Trip",
                type: "date",
                nullable: true,
                oldClrType: typeof(DateOnly),
                oldType: "date");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "CreatedAt",
                table: "Trip",
                type: "timestamp with time zone",
                nullable: false,
                defaultValueSql: "CURRENT_TIMESTAMP");

            migrationBuilder.AddColumn<int>(
                name: "DayCount",
                table: "Trip",
                type: "integer",
                nullable: false,
                defaultValue: 1);

            // Existing trips always had both dates, so their day count comes from the date range.
            // This must run before CK_Trip_Dates and CK_Trip_DayCount are added below.
            migrationBuilder.Sql("UPDATE \"Trip\" SET \"DayCount\" = \"EndDate\" - \"StartDate\" + 1;");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "UpdatedAt",
                table: "Trip",
                type: "timestamp with time zone",
                nullable: false,
                defaultValueSql: "CURRENT_TIMESTAMP");

            migrationBuilder.CreateTable(
                name: "TripDestination",
                columns: table => new
                {
                    TripId = table.Column<Guid>(type: "uuid", nullable: false),
                    DestinationId = table.Column<Guid>(type: "uuid", nullable: false),
                    Position = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TripDestination", x => new { x.TripId, x.DestinationId });
                    table.ForeignKey(
                        name: "FK_TripDestination_Destination_DestinationId",
                        column: x => x.DestinationId,
                        principalTable: "Destination",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_TripDestination_Trip_TripId",
                        column: x => x.TripId,
                        principalTable: "Trip",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_Trip_Dates",
                table: "Trip",
                sql: "(\"StartDate\" IS NULL AND \"EndDate\" IS NULL) OR (\"StartDate\" IS NOT NULL AND \"EndDate\" IS NOT NULL AND \"EndDate\" = \"StartDate\" + (\"DayCount\" - 1))");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Trip_DayCount",
                table: "Trip",
                sql: "\"DayCount\" BETWEEN 1 AND 30");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Trip_Travelers",
                table: "Trip",
                sql: "\"Travelers\" BETWEEN 1 AND 20");

            migrationBuilder.CreateIndex(
                name: "IX_TripDestination_DestinationId",
                table: "TripDestination",
                column: "DestinationId");

            migrationBuilder.AddForeignKey(
                name: "FK_Trip_User_UserId",
                table: "Trip",
                column: "UserId",
                principalTable: "User",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Trip_User_UserId",
                table: "Trip");

            migrationBuilder.DropTable(
                name: "TripDestination");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Trip_Dates",
                table: "Trip");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Trip_DayCount",
                table: "Trip");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Trip_Travelers",
                table: "Trip");

            migrationBuilder.DropColumn(
                name: "CreatedAt",
                table: "Trip");

            migrationBuilder.DropColumn(
                name: "DayCount",
                table: "Trip");

            migrationBuilder.DropColumn(
                name: "UpdatedAt",
                table: "Trip");

            migrationBuilder.AlterColumn<DateOnly>(
                name: "Date",
                table: "TripDay",
                type: "date",
                nullable: false,
                defaultValue: new DateOnly(1, 1, 1),
                oldClrType: typeof(DateOnly),
                oldType: "date",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "Title",
                table: "Trip",
                type: "text",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(100)",
                oldMaxLength: 100);

            migrationBuilder.AlterColumn<DateOnly>(
                name: "StartDate",
                table: "Trip",
                type: "date",
                nullable: false,
                defaultValue: new DateOnly(1, 1, 1),
                oldClrType: typeof(DateOnly),
                oldType: "date",
                oldNullable: true);

            migrationBuilder.AlterColumn<DateOnly>(
                name: "EndDate",
                table: "Trip",
                type: "date",
                nullable: false,
                defaultValue: new DateOnly(1, 1, 1),
                oldClrType: typeof(DateOnly),
                oldType: "date",
                oldNullable: true);

            migrationBuilder.AddForeignKey(
                name: "FK_Trip_User_UserId",
                table: "Trip",
                column: "UserId",
                principalTable: "User",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }
    }
}
