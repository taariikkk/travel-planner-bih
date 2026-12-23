using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TravelPlanner.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddDestinationIsDestination : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Every stored record starts as a destination; the manual layer (manual-destinations.json)
            // and the next refresh mark the imported ones that are not.
            migrationBuilder.AddColumn<bool>(
                name: "IsDestination",
                table: "Destination",
                type: "boolean",
                nullable: false,
                defaultValue: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "IsDestination",
                table: "Destination");
        }
    }
}
