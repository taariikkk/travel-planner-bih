using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TravelPlanner.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddExpenseDay : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "TripDayId",
                table: "Expense",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Expense_TripDayId",
                table: "Expense",
                column: "TripDayId");

            migrationBuilder.AddForeignKey(
                name: "FK_Expense_TripDay_TripDayId",
                table: "Expense",
                column: "TripDayId",
                principalTable: "TripDay",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Expense_TripDay_TripDayId",
                table: "Expense");

            migrationBuilder.DropIndex(
                name: "IX_Expense_TripDayId",
                table: "Expense");

            migrationBuilder.DropColumn(
                name: "TripDayId",
                table: "Expense");
        }
    }
}
