using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TravelPlanner.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddTripNights : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "AccommodationId",
                table: "TripDay",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_TripDay_AccommodationId",
                table: "TripDay",
                column: "AccommodationId");

            migrationBuilder.AddForeignKey(
                name: "FK_TripDay_Accommodation_AccommodationId",
                table: "TripDay",
                column: "AccommodationId",
                principalTable: "Accommodation",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_TripDay_Accommodation_AccommodationId",
                table: "TripDay");

            migrationBuilder.DropIndex(
                name: "IX_TripDay_AccommodationId",
                table: "TripDay");

            migrationBuilder.DropColumn(
                name: "AccommodationId",
                table: "TripDay");
        }
    }
}
