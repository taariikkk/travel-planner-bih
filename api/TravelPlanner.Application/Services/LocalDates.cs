namespace TravelPlanner.Application.Services;

/// <summary>Which calendar day a moment falls on in a time zone.</summary>
internal static class LocalDates
{
    /// <summary>Trips are in Bosnia and Herzegovina, so their "today" is the date there, wherever the user is.</summary>
    internal const string Sarajevo = "Europe/Sarajevo";

    internal static DateOnly DateIn(this DateTimeOffset moment, string timeZoneId) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(moment, TimeZoneInfo.FindSystemTimeZoneById(timeZoneId)).Date);
}
