using System;
using Microsoft.EntityFrameworkCore.Migrations;
using NetTopologySuite.Geometries;

#nullable disable

namespace TravelPlanner.Api.Migrations
{
    /// <inheritdoc />
    public partial class ExpandAccommodation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "PricePerNightKM",
                table: "Accommodation");

            migrationBuilder.AlterColumn<string>(
                name: "Type",
                table: "Accommodation",
                type: "character varying(16)",
                maxLength: 16,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "text");

            migrationBuilder.AlterColumn<string>(
                name: "Name",
                table: "Accommodation",
                type: "character varying(100)",
                maxLength: 100,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "text");

            migrationBuilder.AlterColumn<string>(
                name: "ContactLink",
                table: "Accommodation",
                type: "text",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "text");

            migrationBuilder.AddColumn<string>(
                name: "Address",
                table: "Accommodation",
                type: "character varying(200)",
                maxLength: 200,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "DescriptionBs",
                table: "Accommodation",
                type: "character varying(600)",
                maxLength: 600,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "DescriptionEn",
                table: "Accommodation",
                type: "character varying(600)",
                maxLength: 600,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "ExternalId",
                table: "Accommodation",
                type: "character varying(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ImageAltBs",
                table: "Accommodation",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ImageAltEn",
                table: "Accommodation",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ImageAuthor",
                table: "Accommodation",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ImageLicense",
                table: "Accommodation",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ImageLicenseUrl",
                table: "Accommodation",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ImageSourceUrl",
                table: "Accommodation",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ImageUrl",
                table: "Accommodation",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsActive",
                table: "Accommodation",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<Point>(
                name: "Location",
                table: "Accommodation",
                type: "geometry (point,4326)",
                nullable: false);

            migrationBuilder.AddColumn<string>(
                name: "ManualKey",
                table: "Accommodation",
                type: "character varying(120)",
                maxLength: 120,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Phone",
                table: "Accommodation",
                type: "character varying(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "PriceCheckedOn",
                table: "Accommodation",
                type: "date",
                nullable: false,
                defaultValue: new DateOnly(1, 1, 1));

            migrationBuilder.AddColumn<bool>(
                name: "PriceIsApproximate",
                table: "Accommodation",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<decimal>(
                name: "PriceMaxKM",
                table: "Accommodation",
                type: "numeric(8,2)",
                precision: 8,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "PriceMinKM",
                table: "Accommodation",
                type: "numeric(8,2)",
                precision: 8,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<string>(
                name: "PriceSourceUrl",
                table: "Accommodation",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Source",
                table: "Accommodation",
                type: "character varying(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateIndex(
                name: "IX_Accommodation_ExternalId",
                table: "Accommodation",
                column: "ExternalId",
                unique: true,
                filter: "\"ExternalId\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Accommodation_ManualKey",
                table: "Accommodation",
                column: "ManualKey",
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_Accommodation_Contact",
                table: "Accommodation",
                sql: "\"ContactLink\" IS NOT NULL OR \"Phone\" IS NOT NULL");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Accommodation_Image",
                table: "Accommodation",
                sql: "num_nonnulls(\"ImageUrl\", \"ImageAuthor\", \"ImageLicense\", \"ImageSourceUrl\", \"ImageAltBs\", \"ImageAltEn\") IN (0, 6)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Accommodation_Price",
                table: "Accommodation",
                sql: "\"PriceMinKM\" > 0 AND \"PriceMaxKM\" >= \"PriceMinKM\" AND \"PriceMaxKM\" <= 10000");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Accommodation_Type",
                table: "Accommodation",
                sql: "\"Type\" IN ('hotel', 'guesthouse', 'hostel', 'apartment', 'chalet')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Accommodation_ExternalId",
                table: "Accommodation");

            migrationBuilder.DropIndex(
                name: "IX_Accommodation_ManualKey",
                table: "Accommodation");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Accommodation_Contact",
                table: "Accommodation");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Accommodation_Image",
                table: "Accommodation");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Accommodation_Price",
                table: "Accommodation");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Accommodation_Type",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "Address",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "DescriptionBs",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "DescriptionEn",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "ExternalId",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "ImageAltBs",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "ImageAltEn",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "ImageAuthor",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "ImageLicense",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "ImageLicenseUrl",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "ImageSourceUrl",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "ImageUrl",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "IsActive",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "Location",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "ManualKey",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "Phone",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "PriceCheckedOn",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "PriceIsApproximate",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "PriceMaxKM",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "PriceMinKM",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "PriceSourceUrl",
                table: "Accommodation");

            migrationBuilder.DropColumn(
                name: "Source",
                table: "Accommodation");

            migrationBuilder.AlterColumn<string>(
                name: "Type",
                table: "Accommodation",
                type: "text",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(16)",
                oldMaxLength: 16);

            migrationBuilder.AlterColumn<string>(
                name: "Name",
                table: "Accommodation",
                type: "text",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(100)",
                oldMaxLength: 100);

            migrationBuilder.AlterColumn<string>(
                name: "ContactLink",
                table: "Accommodation",
                type: "text",
                nullable: false,
                defaultValue: "",
                oldClrType: typeof(string),
                oldType: "text",
                oldNullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "PricePerNightKM",
                table: "Accommodation",
                type: "numeric(18,2)",
                precision: 18,
                scale: 2,
                nullable: false,
                defaultValue: 0m);
        }
    }
}
