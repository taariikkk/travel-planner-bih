using TravelPlanner.Api.Domain.Entities;

namespace TravelPlanner.Application.Exceptions;

/// <summary>The trip already holds the most expenses a trip may have.</summary>
public sealed class ExpenseLimitException() : Exception($"A trip can have at most {Expense.MaxPerTrip} expenses.");

/// <summary>The expense is not on this trip, for example because it was removed in another tab.</summary>
public sealed class UnknownExpenseException() : Exception("The expense was not found.");
