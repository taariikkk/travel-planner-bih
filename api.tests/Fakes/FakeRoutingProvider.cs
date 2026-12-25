using System.Collections.Concurrent;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Api.Tests.Fakes;

/// <summary>Answers every leg with 1,000 m and 600 s in a straight line, unless <see cref="Answer"/> says otherwise, and keeps what it was asked.</summary>
internal sealed class FakeRoutingProvider : IRoutingProvider
{
    private readonly ConcurrentQueue<Call> calls = new();

    public sealed record Call(IReadOnlyList<RouteCoordinate> Waypoints, RouteTravelMode Mode);

    public IReadOnlyList<Call> Calls => [.. calls];

    public Func<Call, RouteResult> Answer { get; set; } = call => Route(call);

    public Task<RouteResult> GetRouteAsync(IReadOnlyList<RouteCoordinate> waypoints, RouteTravelMode travelMode, CancellationToken cancellationToken)
    {
        var call = new Call(waypoints, travelMode);
        calls.Enqueue(call);
        return Task.FromResult(Answer(call));
    }

    /// <param name="snapMeters">How far the last waypoint is from the nearest road.</param>
    public static RouteResult Route(Call call, double snapMeters = 0) => RouteResult.Success(new RouteData(
        call.Waypoints.Zip(call.Waypoints.Skip(1), (from, to) => new RouteLeg(1000, 600, [from, to])).ToList(),
        call.Waypoints.Select((_, index) => index == call.Waypoints.Count - 1 ? snapMeters : 0).ToList()));
}
