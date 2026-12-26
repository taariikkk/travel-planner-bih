using TravelPlanner.Api.Domain.Entities;
using Xunit;

namespace TravelPlanner.Api.Tests.Domain;

/// <summary>Where the traveller sleeps: every day of a trip knows its own night.</summary>
public sealed class TripNightsTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 26, 10, 0, 0, TimeSpan.Zero);
    private static readonly Guid Europe = Guid.NewGuid();
    private static readonly Guid Pension = Guid.NewGuid();

    private readonly Trip trip = Trip.Plan(Guid.NewGuid(), "Hercegovina", new DateOnly(2027, 5, 14), 4, 2, [], Now);

    [Fact]
    public void A_new_trip_has_no_accommodation() => AssertNights(null, null, null, null);

    [Fact]
    public void Only_the_named_nights_change()
    {
        trip.SetNights([new(1, Europe), new(2, Europe)], Now);
        trip.SetNights([new(3, Pension)], Now.AddHours(1));

        AssertNights(Europe, Europe, Pension, null);
        Assert.Equal(Now.AddHours(1), trip.UpdatedAt);
    }

    [Fact]
    public void Another_hotel_can_take_over_in_the_middle_of_the_trip()
    {
        trip.SetNights([new(1, Europe), new(2, Europe), new(3, Europe)], Now);
        trip.SetNights([new(3, null), new(2, Pension)], Now);

        AssertNights(Europe, Pension, null, null);
    }

    [Fact]
    public void Shortening_forgets_the_removed_nights_and_a_day_added_later_has_none()
    {
        trip.SetNights([new(1, Europe), new(3, Pension), new(4, Pension)], Now);

        // A night is not a planned item: it takes one choice to bring back, so it does not ask for permission.
        trip.Reschedule(trip.StartDate, 3, removePlannedDays: false, Now);
        AssertNights(Europe, null, Pension);

        trip.Reschedule(trip.StartDate, 4, removePlannedDays: false, Now);
        AssertNights(Europe, null, Pension, null);
    }

    [Fact]
    public void Nights_stay_with_their_day_number_when_the_dates_move()
    {
        trip.SetNights([new(2, Europe)], Now);

        trip.Reschedule(new DateOnly(2027, 6, 1), 4, removePlannedDays: false, Now);
        trip.Reschedule(null, 4, removePlannedDays: false, Now);

        AssertNights(null, Europe, null, null);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(5)]
    public void An_unknown_day_refuses_the_whole_change(int dayNumber)
    {
        Assert.Throws<ArgumentException>(() => trip.SetNights([new(1, Europe), new(dayNumber, Europe)], Now.AddHours(1)));

        AssertNights(null, null, null, null);
        Assert.Equal(Now, trip.UpdatedAt);
    }

    [Fact]
    public void A_night_is_named_once()
    {
        Assert.Throws<ArgumentException>(() => trip.SetNights([new(1, Europe), new(1, Pension)], Now));

        AssertNights(null, null, null, null);
    }

    private void AssertNights(params Guid?[] expected) => Assert.Equal(expected, trip.Days.Select(day => day.AccommodationId));
}
