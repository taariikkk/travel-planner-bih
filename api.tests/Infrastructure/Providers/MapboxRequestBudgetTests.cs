using Microsoft.Extensions.Options;
using TravelPlanner.Infrastructure.Providers;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Providers;

public sealed class MapboxRequestBudgetTests
{
    private readonly Clock clock = new();

    [Fact]
    public void Starts_again_on_the_next_UTC_day()
    {
        var budget = Budget(limit: 2);

        Assert.True(budget.TrySpend());
        Assert.True(budget.TrySpend());
        Assert.False(budget.TrySpend());

        clock.Now = new(2026, 12, 25, 23, 59, 59, TimeSpan.Zero);
        Assert.False(budget.TrySpend());

        clock.Now = new(2026, 12, 26, 0, 0, 0, TimeSpan.Zero);
        Assert.True(budget.TrySpend());
    }

    [Fact]
    public void Parallel_requests_never_go_over_the_limit()
    {
        var budget = Budget(limit: 10);
        var allowed = 0;

        Parallel.For(0, 100, _ => { if (budget.TrySpend()) Interlocked.Increment(ref allowed); });

        Assert.Equal(10, allowed);
    }

    private MapboxRequestBudget Budget(int limit) => new(clock, Options.Create(new MapboxOptions { DailyRequestLimit = limit }));

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 12, 25, 10, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }
}
