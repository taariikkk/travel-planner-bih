using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TravelPlanner.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddTripBudget : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "PlannedBudgetKM",
                table: "Trip",
                type: "numeric(12,2)",
                precision: 12,
                scale: 2,
                nullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "Description",
                table: "Expense",
                type: "character varying(120)",
                maxLength: 120,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "text");

            migrationBuilder.AlterColumn<string>(
                name: "Category",
                table: "Expense",
                type: "character varying(16)",
                maxLength: 16,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "text");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "CreatedAt",
                table: "Expense",
                type: "timestamp with time zone",
                nullable: false,
                defaultValueSql: "CURRENT_TIMESTAMP");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Trip_PlannedBudget",
                table: "Trip",
                sql: "\"PlannedBudgetKM\" > 0 AND \"PlannedBudgetKM\" <= 1000000");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Expense_Amount",
                table: "Expense",
                sql: "\"AmountKM\" > 0 AND \"AmountKM\" <= 100000");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Expense_Category",
                table: "Expense",
                sql: "\"Category\" IN ('accommodation', 'food', 'transport', 'activities', 'other')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Trip_PlannedBudget",
                table: "Trip");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Expense_Amount",
                table: "Expense");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Expense_Category",
                table: "Expense");

            migrationBuilder.DropColumn(
                name: "PlannedBudgetKM",
                table: "Trip");

            migrationBuilder.DropColumn(
                name: "CreatedAt",
                table: "Expense");

            migrationBuilder.AlterColumn<string>(
                name: "Description",
                table: "Expense",
                type: "text",
                nullable: false,
                defaultValue: "",
                oldClrType: typeof(string),
                oldType: "character varying(120)",
                oldMaxLength: 120,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "Category",
                table: "Expense",
                type: "text",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(16)",
                oldMaxLength: 16);
        }
    }
}
