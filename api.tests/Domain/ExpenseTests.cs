using TravelPlanner.Api.Domain.Entities;
using Xunit;

namespace TravelPlanner.Api.Tests.Domain;

public sealed class ExpenseTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 26, 10, 0, 0, TimeSpan.Zero);
    private static readonly Guid TripId = Guid.NewGuid();
    private static readonly Guid DayId = Guid.NewGuid();

    public static TheoryData<decimal> InvalidAmounts => new() { 0m, -1m, 100_000.01m, 12.345m, 0.001m };

    [Fact]
    public void Create_keeps_what_was_entered()
    {
        var expense = Expense.Create(TripId, ExpenseCategory.Food, 12.40m, "  Ćevapi  ", Now, DayId);

        Assert.NotEqual(Guid.Empty, expense.Id);
        Assert.Equal((TripId, DayId), (expense.TripId, expense.TripDayId));
        Assert.Equal(ExpenseCategory.Food, expense.Category);
        Assert.Equal(12.40m, expense.AmountKM);
        Assert.Equal("Ćevapi", expense.Description);
        Assert.Equal(Now, expense.CreatedAt);
    }

    [Fact]
    public void An_expense_needs_no_day() =>
        Assert.Null(Expense.Create(TripId, ExpenseCategory.Food, 12.40m, null, Now).TripDayId);

    [Theory]
    [InlineData(0.01)]
    [InlineData(100_000)]
    public void Create_accepts_the_limits(double amount)
    {
        var description = new string('a', Expense.MaxDescriptionLength);

        var expense = Expense.Create(TripId, ExpenseCategory.Other, (decimal)amount, $" {description} ", Now);

        Assert.Equal((decimal)amount, expense.AmountKM);
        Assert.Equal(description, expense.Description);
    }

    [Fact]
    public void A_trailing_zero_is_not_a_third_decimal() =>
        Assert.Equal(12.5m, Expense.Create(TripId, ExpenseCategory.Food, 12.500m, null, Now).AmountKM);

    [Theory]
    [MemberData(nameof(InvalidAmounts))]
    public void Create_rejects_an_amount_outside_the_limits_or_with_more_than_two_decimals(decimal amount) =>
        Assert.Throws<ArgumentOutOfRangeException>(() => Expense.Create(TripId, ExpenseCategory.Food, amount, null, Now));

    [Fact]
    public void Create_rejects_an_unknown_category() =>
        Assert.Throws<ArgumentOutOfRangeException>(() => Expense.Create(TripId, (ExpenseCategory)9, 10m, null, Now));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void An_empty_description_is_stored_as_none(string? description) =>
        Assert.Null(Expense.Create(TripId, ExpenseCategory.Food, 10m, description, Now).Description);

    [Fact]
    public void Create_rejects_a_description_that_is_too_long() =>
        Assert.Throws<ArgumentException>(() => Expense.Create(TripId, ExpenseCategory.Food, 10m, new string('a', 121), Now));

    [Fact]
    public void Update_replaces_every_detail_and_keeps_when_it_was_added()
    {
        var expense = Expense.Create(TripId, ExpenseCategory.Food, 10m, "Ručak", Now, DayId);
        var id = expense.Id;

        expense.Update(ExpenseCategory.Transport, 24m, description: null, tripDayId: null);

        Assert.Equal(id, expense.Id);
        Assert.Equal((ExpenseCategory.Transport, 24m, null, null, Now), (expense.Category, expense.AmountKM, expense.Description, expense.TripDayId, expense.CreatedAt));
    }

    [Fact]
    public void A_refused_update_changes_nothing()
    {
        var expense = Expense.Create(TripId, ExpenseCategory.Food, 10m, "Ručak", Now, DayId);

        Assert.Throws<ArgumentOutOfRangeException>(() => expense.Update(ExpenseCategory.Transport, 0m, "Taksi", tripDayId: null));
        Assert.Throws<ArgumentException>(() => expense.Update(ExpenseCategory.Transport, 24m, new string('a', 121), tripDayId: null));

        Assert.Equal((ExpenseCategory.Food, 10m, "Ručak", DayId), (expense.Category, expense.AmountKM, expense.Description, expense.TripDayId));
    }

    [Fact]
    public void Every_category_has_a_key_that_reads_back()
    {
        Assert.Equal(
            ["accommodation", "food", "transport", "activities", "other"],
            ExpenseCategories.All.Select(ExpenseCategories.NameOf));
        Assert.Equal(Enum.GetValues<ExpenseCategory>(), ExpenseCategories.All);
        Assert.All(ExpenseCategories.All, category =>
        {
            Assert.True(ExpenseCategories.TryParse(ExpenseCategories.NameOf(category), out var parsed));
            Assert.Equal(category, parsed);
        });
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Food")]
    [InlineData("hrana")]
    [InlineData("1")]
    public void Anything_else_is_not_a_category(string? name) =>
        Assert.False(ExpenseCategories.TryParse(name, out _));
}
