namespace TravelPlanner.Api.Domain.Entities;

public enum ExpenseCategory
{
    Accommodation,
    Food,
    Transport,
    Activities,
    Other,
}

/// <summary>The names the database and the API use for <see cref="ExpenseCategory"/>, in the order they are shown.</summary>
public static class ExpenseCategories
{
    public static IReadOnlyList<ExpenseCategory> All { get; } =
        [ExpenseCategory.Accommodation, ExpenseCategory.Food, ExpenseCategory.Transport, ExpenseCategory.Activities, ExpenseCategory.Other];

    public static string NameOf(ExpenseCategory category) => category switch
    {
        ExpenseCategory.Accommodation => "accommodation",
        ExpenseCategory.Food => "food",
        ExpenseCategory.Transport => "transport",
        ExpenseCategory.Activities => "activities",
        ExpenseCategory.Other => "other",
        _ => throw new ArgumentOutOfRangeException(nameof(category), category, "Unknown expense category."),
    };

    /// <summary>Knows only the exact names; "Food" and "1" are not categories.</summary>
    public static bool TryParse(string? name, out ExpenseCategory category)
    {
        foreach (var known in All)
        {
            if (NameOf(known) == name)
            {
                category = known;
                return true;
            }
        }
        category = default;
        return false;
    }
}
