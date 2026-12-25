using Microsoft.Extensions.Options;

namespace TravelPlanner.Infrastructure.Providers;

/// <summary>
/// Caps Directions requests per UTC day, so that the free monthly quota cannot run out unnoticed. The count lives in
/// memory: it starts again with the process and assumes one API instance (assumption for the MVP; Overpass keeps its
/// budget in the database).
/// </summary>
public sealed class MapboxRequestBudget(TimeProvider clock, IOptions<MapboxOptions> options)
{
    private readonly Lock gate = new();
    private DateOnly day;
    private int spent;

    public bool TrySpend()
    {
        var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
        lock (gate)
        {
            if (today != day) (day, spent) = (today, 0);
            if (spent >= options.Value.DailyRequestLimit) return false;
            spent++;
            return true;
        }
    }
}
