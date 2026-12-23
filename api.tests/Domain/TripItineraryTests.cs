using TravelPlanner.Api.Domain.Entities;
using Xunit;

namespace TravelPlanner.Api.Tests.Domain;

public sealed class TripItineraryTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 10, 0, 0, TimeSpan.Zero);
    private static readonly ItineraryItemDetails NoDetails = new();

    private readonly Trip trip = Trip.Plan(Guid.NewGuid(), "Hercegovina", new DateOnly(2027, 5, 14), 3, 2, [], Now);

    // (hasPlace, details): each breaks exactly one rule.
    public static TheoryData<bool, ItineraryItemDetails> InvalidDetails => new()
    {
        { true, new(Title: "Ručak") },
        { false, new() },
        { false, new(Title: "   ") },
        { false, new(Title: new string('a', 121)) },
        { false, new(Title: "Ručak", TravelMode: TravelMode.Walk) },
        { true, new(TravelMode: (TravelMode)7) },
        { true, new(DurationMinutes: 4) },
        { true, new(DurationMinutes: 721) },
        { true, new(StartTime: new TimeOnly(9, 30, 15)) },
        { true, new(Notes: new string('a', 501)) },
    };

    [Fact]
    public void Items_are_appended_or_inserted_at_a_position()
    {
        Add(1, "a");
        Add(1, "b");
        Add(1, "first", position: 0);
        Add(1, "third", position: 2);
        Add(1, "last", position: 4);

        AssertDay(1, "first", "a", "third", "b", "last");
        AssertDay(2);
    }

    [Fact]
    public void A_place_keeps_its_details_and_no_title()
    {
        var placeId = Guid.NewGuid();

        var item = trip.AddItem(2, placeId, new(null, new TimeOnly(9, 30), 90, TravelMode.Drive, "  Karte unaprijed "), position: null, Now);

        Assert.NotEqual(Guid.Empty, item.Id);
        Assert.Equal(trip.Days[1].Id, item.TripDayId);
        Assert.Equal(placeId, item.PlaceId);
        Assert.Null(item.Title);
        Assert.Equal(new TimeOnly(9, 30), item.StartTime);
        Assert.Equal(90, item.DurationMinutes);
        Assert.Equal(TravelMode.Drive, item.TravelMode);
        Assert.Equal("Karte unaprijed", item.Notes);
        Assert.Same(item, trip.FindItem(item.Id));
    }

    [Fact]
    public void A_free_item_has_a_trimmed_title_and_blank_notes_are_dropped()
    {
        var item = trip.AddItem(1, placeId: null, new(Title: "  Ručak ", Notes: "   "), position: null, Now);

        Assert.Null(item.PlaceId);
        Assert.Equal("Ručak", item.Title);
        Assert.Null(item.Notes);
        Assert.Null(item.StartTime);
        Assert.Null(item.DurationMinutes);
        Assert.Null(item.TravelMode);
    }

    [Theory]
    [InlineData(5, 120, 500)]
    [InlineData(720, 1, 1)]
    public void The_limits_themselves_are_allowed(int minutes, int titleLength, int notesLength)
    {
        var item = trip.AddItem(1, placeId: null, new(new string('a', titleLength), DurationMinutes: minutes, Notes: new string('b', notesLength)), position: null, Now);

        Assert.Equal(minutes, item.DurationMinutes);
        Assert.Equal(titleLength, item.Title!.Length);
        Assert.Equal(notesLength, item.Notes!.Length);
    }

    [Theory]
    [MemberData(nameof(InvalidDetails))]
    public void Invalid_details_are_refused_on_add_and_update(bool hasPlace, ItineraryItemDetails details)
    {
        var existing = hasPlace ? trip.AddItem(1, Guid.NewGuid(), NoDetails, position: null, Now) : Add(1, "Ručak");

        Assert.ThrowsAny<ArgumentException>(() => trip.AddItem(1, hasPlace ? Guid.NewGuid() : null, details, position: null, Now.AddHours(1)));
        Assert.ThrowsAny<ArgumentException>(() => trip.UpdateItem(existing.Id, details, Now.AddHours(1)));

        Assert.Same(existing, Assert.Single(trip.Days[0].ItineraryItems));
        Assert.Equal(hasPlace ? null : "Ručak", existing.Title);
        Assert.Null(existing.DurationMinutes);
        Assert.Equal(Now, trip.UpdatedAt);
    }

    [Fact]
    public void The_same_place_can_be_planned_twice()
    {
        var bridge = Guid.NewGuid();

        trip.AddItem(1, bridge, NoDetails, position: null, Now);
        trip.AddItem(1, bridge, NoDetails, position: null, Now);

        Assert.Equal(2, trip.Days[0].ItineraryItems.Count);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(2)]
    public void A_position_outside_the_day_is_refused(int position)
    {
        var item = Add(1, "a");
        Add(2, "b");

        Assert.Throws<ArgumentOutOfRangeException>(() => Add(1, "c", position));
        Assert.Throws<ArgumentOutOfRangeException>(() => trip.MoveItem(item.Id, 2, position, Now));

        AssertDay(1, "a");
        AssertDay(2, "b");
    }

    [Fact]
    public void A_day_holds_fifteen_items()
    {
        for (var index = 0; index < 15; index++)
            Add(1, $"{index}");
        var other = Add(2, "other");

        Assert.Throws<InvalidOperationException>(() => Add(1, "sixteenth"));
        Assert.Throws<InvalidOperationException>(() => trip.MoveItem(other.Id, 1, position: null, Now));
        Assert.Equal(15, trip.Days[0].ItineraryItems.Count);
        AssertDay(2, "other");

        // A full day can still be rearranged.
        trip.MoveItem(trip.Days[0].ItineraryItems[0].Id, 1, position: 14, Now);
        Assert.Equal("0", trip.Days[0].ItineraryItems[14].Title);
    }

    [Fact]
    public void Updating_replaces_every_detail_and_nothing_else()
    {
        var placeId = Guid.NewGuid();
        Add(1, "a");
        var item = trip.AddItem(1, placeId, new(null, new TimeOnly(9, 30), 90, TravelMode.Drive, "Karte"), position: null, Now);

        trip.UpdateItem(item.Id, new(DurationMinutes: 45), Now);

        Assert.Equal(45, item.DurationMinutes);
        Assert.Null(item.StartTime);
        Assert.Null(item.TravelMode);
        Assert.Null(item.Notes);
        Assert.Equal(placeId, item.PlaceId);
        Assert.Equal(1, item.Order);
    }

    [Fact]
    public void Removing_an_item_closes_the_gap()
    {
        Add(1, "a");
        var removed = Add(1, "b");
        Add(1, "c");

        trip.RemoveItem(removed.Id, Now);

        AssertDay(1, "a", "c");
        Assert.Null(trip.FindItem(removed.Id));
    }

    [Theory]
    [InlineData("a", 2, "b", "c", "a", "d")]
    [InlineData("d", 0, "d", "a", "b", "c")]
    [InlineData("b", null, "a", "c", "d", "b")]
    [InlineData("c", 2, "a", "b", "c", "d")]
    public void Moving_within_a_day_counts_the_position_after_the_move(string title, int? position, params string[] expected)
    {
        foreach (var name in new[] { "a", "b", "c", "d" })
            Add(1, name);

        trip.MoveItem(Id(title), 1, position, Now);

        AssertDay(1, expected);
    }

    [Theory]
    [InlineData(1, "x", "b", "y")]
    [InlineData(null, "x", "y", "b")]
    public void Moving_to_another_day_renumbers_both(int? position, params string[] expected)
    {
        foreach (var name in new[] { "a", "b", "c" })
            Add(1, name);
        Add(3, "x");
        Add(3, "y");
        var item = trip.FindItem(Id("b"))!;

        trip.MoveItem(item.Id, 3, position, Now);

        AssertDay(1, "a", "c");
        AssertDay(3, expected);
        Assert.Equal(trip.Days[2].Id, item.TripDayId);
    }

    [Fact]
    public void Reordering_follows_the_given_ids()
    {
        foreach (var name in new[] { "a", "b", "c" })
            Add(2, name);

        trip.ReorderDay(2, [Id("c"), Id("a"), Id("b")], Now);

        AssertDay(2, "c", "a", "b");
    }

    [Fact]
    public void Reordering_needs_exactly_the_items_of_the_day()
    {
        Add(1, "a");
        Add(1, "b");
        Add(2, "other day");

        Assert.Throws<ArgumentException>(() => trip.ReorderDay(1, [Id("b")], Now));
        Assert.Throws<ArgumentException>(() => trip.ReorderDay(1, [Id("b"), Id("b")], Now));
        Assert.Throws<ArgumentException>(() => trip.ReorderDay(1, [Id("b"), Id("other day")], Now));
        Assert.Throws<ArgumentException>(() => trip.ReorderDay(1, [Id("b"), Id("a"), Id("other day")], Now));

        AssertDay(1, "a", "b");
    }

    [Theory]
    [InlineData(0)]
    [InlineData(4)]
    public void An_unknown_day_is_refused(int dayNumber)
    {
        var item = Add(1, "a");

        Assert.Null(trip.FindDay(dayNumber));
        Assert.ThrowsAny<ArgumentException>(() => Add(dayNumber, "b"));
        Assert.ThrowsAny<ArgumentException>(() => trip.MoveItem(item.Id, dayNumber, position: null, Now));
        Assert.ThrowsAny<ArgumentException>(() => trip.ReorderDay(dayNumber, [], Now));
        AssertDay(1, "a");
    }

    [Fact]
    public void An_unknown_item_is_refused()
    {
        Add(1, "a");
        var unknown = Guid.NewGuid();

        Assert.Null(trip.FindItem(unknown));
        Assert.ThrowsAny<ArgumentException>(() => trip.UpdateItem(unknown, new(Title: "b"), Now));
        Assert.ThrowsAny<ArgumentException>(() => trip.RemoveItem(unknown, Now));
        Assert.ThrowsAny<ArgumentException>(() => trip.MoveItem(unknown, 1, position: null, Now));
        AssertDay(1, "a");
    }

    [Fact]
    public void Every_itinerary_change_moves_UpdatedAt()
    {
        var item = trip.AddItem(1, placeId: null, new(Title: "a"), position: null, Now.AddHours(1));
        Assert.Equal(Now.AddHours(1), trip.UpdatedAt);

        trip.UpdateItem(item.Id, new(Title: "b"), Now.AddHours(2));
        Assert.Equal(Now.AddHours(2), trip.UpdatedAt);

        trip.MoveItem(item.Id, 2, position: 0, Now.AddHours(3));
        Assert.Equal(Now.AddHours(3), trip.UpdatedAt);

        trip.ReorderDay(2, [item.Id], Now.AddHours(4));
        Assert.Equal(Now.AddHours(4), trip.UpdatedAt);

        trip.RemoveItem(item.Id, Now.AddHours(5));
        Assert.Equal(Now.AddHours(5), trip.UpdatedAt);
    }

    private ItineraryItem Add(int dayNumber, string title, int? position = null) =>
        trip.AddItem(dayNumber, placeId: null, new(Title: title), position, Now);

    private Guid Id(string title) => trip.Days.SelectMany(day => day.ItineraryItems).Single(item => item.Title == title).Id;

    /// <summary>The day's items are in this order, numbered from 0 without gaps.</summary>
    private void AssertDay(int dayNumber, params string[] titles)
    {
        var items = trip.Days.Single(day => day.DayNumber == dayNumber).ItineraryItems;
        Assert.Equal(titles.Select((title, order) => (title, order)), items.Select(item => (item.Title!, item.Order)));
    }
}
