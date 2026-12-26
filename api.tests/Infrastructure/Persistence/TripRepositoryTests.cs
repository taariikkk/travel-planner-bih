using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using NetTopologySuite.Geometries;
using Npgsql;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Services;
using TravelPlanner.Infrastructure.Repositories;
using Xunit;

namespace TravelPlanner.Api.Tests.Infrastructure.Persistence;

public sealed class TripRepositoryTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 10, 0, 0, TimeSpan.Zero);

    [PostgisFact]
    public async Task Add_persists_days_and_ordered_destinations()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var sarajevo = await SeededDestinationIdAsync(context, "sarajevo");
        var mostar = await SeededDestinationIdAsync(context, "mostar");
        var place = await AddPlaceAsync(context);
        var trip = Trip.Plan(user.Id, "Hercegovina", new DateOnly(2027, 5, 12), 3, 2, [mostar, sarajevo], Now);
        trip.AddItem(2, place.Id, new(Notes: "Jutro"), position: null, Now);

        await new TripRepository(context).AddAsync(trip, default);

        await using (var readContext = CreateContext())
        {
            var details = await new TripRepository(readContext).GetDetailsAsync(trip.Id, user.Id, default);

            Assert.NotNull(details);
            Assert.Equal("Hercegovina", details.Title);
            Assert.Equal(new DateOnly(2027, 5, 14), details.EndDate);
            Assert.Equal(Now, details.CreatedAt);
            Assert.Equal([1, 2, 3], details.Days.OrderBy(day => day.DayNumber).Select(day => day.DayNumber));
            Assert.Equal(
                [new DateOnly(2027, 5, 12), new DateOnly(2027, 5, 13), new DateOnly(2027, 5, 14)],
                details.Days.OrderBy(day => day.DayNumber).Select(day => day.Date));
            Assert.Equal(["mostar", "sarajevo"], details.Destinations.OrderBy(link => link.Position).Select(link => link.Destination.Slug));
            // The details response reads the item's place (name, category, coordinates), so it must be loaded.
            var item = Assert.Single(details.Days.Single(day => day.DayNumber == 2).ItineraryItems);
            Assert.Equal("Jutro", item.Notes);
            Assert.NotNull(item.Place);
            Assert.Equal("Trip repository test place", item.Place.Name);
            Assert.Equal(43.859, item.Place.Location.Y);
            Assert.Empty(readContext.ChangeTracker.Entries());
        }
        await DeleteUserAsync(context, user.Id);
        await DeletePlaceAsync(context, place.Id);
    }

    [PostgisFact]
    public async Task Extending_a_saved_trip_inserts_the_new_days()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = Trip.Plan(user.Id, "Trip", new DateOnly(2027, 5, 12), 3, 2, [], Now);
        await new TripRepository(context).AddAsync(trip, default);

        await using (var updateContext = CreateContext())
        {
            var repository = new TripRepository(updateContext);
            var tracked = await repository.FindForUpdateAsync(trip.Id, user.Id, default);
            // Also moves the start, so the three existing rows are updated while two new ones are inserted.
            tracked!.Reschedule(new DateOnly(2027, 6, 1), 5, removePlannedDays: false, Now.AddHours(1));
            await repository.SaveChangesAsync(default);
        }

        await using (var readContext = CreateContext())
        {
            var days = await readContext.TripDays.Where(day => day.TripId == trip.Id).OrderBy(day => day.DayNumber).ToListAsync();
            var saved = await readContext.Trips.SingleAsync(saved => saved.Id == trip.Id);

            Assert.Equal(
                [new DateOnly(2027, 6, 1), new DateOnly(2027, 6, 2), new DateOnly(2027, 6, 3), new DateOnly(2027, 6, 4), new DateOnly(2027, 6, 5)],
                days.Select(day => day.Date));
            Assert.Equal(trip.Days.Select(day => day.Id), days.Take(3).Select(day => day.Id));
            Assert.Equal(5, saved.DayCount);
            Assert.Equal(new DateOnly(2027, 6, 1), saved.StartDate);
            Assert.Equal(new DateOnly(2027, 6, 5), saved.EndDate);
            Assert.Equal(Now.AddHours(1), saved.UpdatedAt);
        }
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task Reordering_destinations_keeps_one_row_per_destination()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var sarajevo = await SeededDestinationIdAsync(context, "sarajevo");
        var mostar = await SeededDestinationIdAsync(context, "mostar");
        var trip = Trip.Plan(user.Id, "Trip", null, 2, 2, [mostar, sarajevo], Now);
        await new TripRepository(context).AddAsync(trip, default);

        await using (var updateContext = CreateContext())
        {
            var repository = new TripRepository(updateContext);
            var tracked = await repository.FindForUpdateAsync(trip.Id, user.Id, default);
            tracked!.SetDestinations([sarajevo, mostar], Now);
            await repository.SaveChangesAsync(default);
        }

        await using (var readContext = CreateContext())
        {
            var links = await readContext.TripDestinations.Where(link => link.TripId == trip.Id).OrderBy(link => link.Position)
                .Select(link => new { link.DestinationId, link.Position }).ToListAsync();

            Assert.Equal([(sarajevo, 0), (mostar, 1)], links.Select(link => (link.DestinationId, link.Position)));
        }
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task Adding_and_removing_destinations_on_a_saved_trip_updates_the_links()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var sarajevo = await SeededDestinationIdAsync(context, "sarajevo");
        var mostar = await SeededDestinationIdAsync(context, "mostar");
        var trebinje = await SeededDestinationIdAsync(context, "trebinje");
        var trip = Trip.Plan(user.Id, "Trip", null, 2, 2, [mostar, sarajevo], Now);
        await new TripRepository(context).AddAsync(trip, default);

        await using (var updateContext = CreateContext())
        {
            var repository = new TripRepository(updateContext);
            var tracked = await repository.FindForUpdateAsync(trip.Id, user.Id, default);
            tracked!.SetDestinations([sarajevo, trebinje], Now);
            await repository.SaveChangesAsync(default);
        }
        await using (var addContext = CreateContext())
        {
            var repository = new TripRepository(addContext);
            var tracked = await repository.FindForUpdateAsync(trip.Id, user.Id, default);
            Assert.True(tracked!.AddDestination(mostar, Now));
            await repository.SaveChangesAsync(default);
        }

        await using (var readContext = CreateContext())
        {
            var links = await readContext.TripDestinations.Where(link => link.TripId == trip.Id).OrderBy(link => link.Position)
                .Select(link => new { link.DestinationId, link.Position }).ToListAsync();

            Assert.Equal([(sarajevo, 0), (trebinje, 1), (mostar, 2)], links.Select(link => (link.DestinationId, link.Position)));
        }
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task Shortening_with_permission_deletes_days_and_their_items()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var place = await AddPlaceAsync(context);
        var trip = Trip.Plan(user.Id, "Trip", null, 3, 2, [], Now);
        trip.AddItem(1, place.Id, new(), position: null, Now);
        trip.AddItem(3, place.Id, new(), position: null, Now);
        await new TripRepository(context).AddAsync(trip, default);

        await using (var updateContext = CreateContext())
        {
            var repository = new TripRepository(updateContext);
            var tracked = await repository.FindForUpdateAsync(trip.Id, user.Id, default);
            Assert.Equal(1, tracked!.PlannedItemsBeyond(2));
            tracked.Reschedule(null, 2, removePlannedDays: true, Now);
            await repository.SaveChangesAsync(default);
        }

        await using (var readContext = CreateContext())
        {
            Assert.Equal([1, 2], await readContext.TripDays.Where(day => day.TripId == trip.Id).OrderBy(day => day.DayNumber).Select(day => day.DayNumber).ToListAsync());
            Assert.Equal([trip.Days[0].ItineraryItems[0].Id], await readContext.ItineraryItems.Where(item => item.PlaceId == place.Id).Select(item => item.Id).ToListAsync());
        }
        await DeleteUserAsync(context, user.Id);
        await DeletePlaceAsync(context, place.Id);
    }

    [PostgisFact]
    public async Task Reads_and_deletes_only_the_owners_trips()
    {
        await using var context = CreateContext();
        var owner = await AddUserAsync(context);
        var otherUser = await AddUserAsync(context);
        var place = await AddPlaceAsync(context);
        var trip = await AddFullTripAsync(context, owner.Id, place.Id);

        await using (var queryContext = CreateContext())
        {
            var repository = new TripRepository(queryContext);

            Assert.Null(await repository.GetDetailsAsync(trip.Id, otherUser.Id, default));
            Assert.Null(await repository.FindForUpdateAsync(trip.Id, otherUser.Id, default));
            Assert.False(await repository.DeleteAsync(trip.Id, otherUser.Id, default));
            Assert.Equal(1, await queryContext.Trips.CountAsync(saved => saved.Id == trip.Id));

            Assert.True(await repository.DeleteAsync(trip.Id, owner.Id, default));
            Assert.False(await repository.DeleteAsync(trip.Id, owner.Id, default));
        }

        await AssertTripRowsAreGoneAsync(trip);
        await DeleteUserAsync(context, owner.Id, otherUser.Id);
        await DeletePlaceAsync(context, place.Id);
    }

    [PostgisFact]
    public async Task Deleting_a_user_deletes_their_trips()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var place = await AddPlaceAsync(context);
        var trip = await AddFullTripAsync(context, user.Id, place.Id);

        await DeleteUserAsync(context, user.Id);

        await AssertTripRowsAreGoneAsync(trip);
        await DeletePlaceAsync(context, place.Id);
    }

    [PostgisFact]
    public async Task FindPlannableDestinationIds_skips_unknown_and_non_destinations()
    {
        await using var context = CreateContext();
        var sarajevo = await SeededDestinationIdAsync(context, "sarajevo");
        var stadium = new Destination
        {
            Id = Guid.NewGuid(), Name = "Trip test stadium", Slug = $"trip-test-stadium-{Guid.NewGuid():N}", Type = "ostalo",
            Source = "wikidata", Region = "Federacija BiH", Description = "Opis", BestTimeToVisit = "Ljeto",
            BudgetTier = "standard", SuggestedStayMinDays = 1, SuggestedStayMaxDays = 1, IsDestination = false
        };
        context.Destinations.Add(stadium);
        await context.SaveChangesAsync();

        try
        {
            var plannable = await new TripRepository(context).FindPlannableDestinationIdsAsync([sarajevo, stadium.Id, Guid.NewGuid()], default);

            Assert.Equal([sarajevo], plannable);
        }
        finally
        {
            await context.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM \"Destination\" WHERE \"Id\" = {stadium.Id}");
        }
    }

    [PostgisFact]
    public async Task ListForUser_returns_newest_first_with_destinations()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var otherUser = await AddUserAsync(context);
        var sarajevo = await SeededDestinationIdAsync(context, "sarajevo");
        var mostar = await SeededDestinationIdAsync(context, "mostar");
        var repository = new TripRepository(context);
        await repository.AddAsync(Trip.Plan(user.Id, "Older", null, 1, 1, [sarajevo], Now), default);
        await repository.AddAsync(Trip.Plan(user.Id, "Newer", null, 1, 1, [mostar, sarajevo], Now.AddHours(1)), default);
        await repository.AddAsync(Trip.Plan(otherUser.Id, "Foreign", null, 1, 1, [], Now.AddHours(2)), default);

        await using (var readContext = CreateContext())
        {
            var trips = await new TripRepository(readContext).ListForUserAsync(user.Id, default);

            Assert.Equal(["Newer", "Older"], trips.Select(trip => trip.Title));
            Assert.Equal(["mostar", "sarajevo"], trips[0].Destinations.OrderBy(link => link.Position).Select(link => link.Destination.Slug));
            Assert.Empty(readContext.ChangeTracker.Entries());
        }
        await DeleteUserAsync(context, user.Id, otherUser.Id);
    }

    [PostgisFact]
    public async Task Database_rejects_inconsistent_trip_rows()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);

        await InsertTripAsync(context, user.Id, "'2027-05-12'", "'2027-05-14'", dayCount: 3, travelers: 2);
        await AssertCheckViolationAsync("CK_Trip_DayCount", () => InsertTripAsync(context, user.Id, "NULL", "NULL", dayCount: 0, travelers: 2));
        await AssertCheckViolationAsync("CK_Trip_DayCount", () => InsertTripAsync(context, user.Id, "NULL", "NULL", dayCount: 31, travelers: 2));
        await AssertCheckViolationAsync("CK_Trip_Travelers", () => InsertTripAsync(context, user.Id, "NULL", "NULL", dayCount: 3, travelers: 21));
        await AssertCheckViolationAsync("CK_Trip_Dates", () => InsertTripAsync(context, user.Id, "'2027-05-12'", "'2027-05-12'", dayCount: 3, travelers: 2));
        await AssertCheckViolationAsync("CK_Trip_Dates", () => InsertTripAsync(context, user.Id, "'2027-05-12'", "NULL", dayCount: 3, travelers: 2));

        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task Items_added_to_a_saved_trip_are_inserted_with_their_details()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var place = await AddPlaceAsync(context);
        var trip = Trip.Plan(user.Id, "Trip", null, 2, 2, [], Now);
        await new TripRepository(context).AddAsync(trip, default);

        await ChangeAsync(trip, tracked =>
        {
            tracked.AddItem(2, place.Id, new(null, new TimeOnly(9, 30), 90, TravelMode.Drive, "Karte"), position: null, Now);
            tracked.AddItem(2, placeId: null, new(Title: "Ručak"), position: 0, Now);
        });

        await using (var readContext = CreateContext())
        {
            var details = await new TripRepository(readContext).GetDetailsAsync(trip.Id, user.Id, default);
            var items = details!.Days.Single(day => day.DayNumber == 2).ItineraryItems.OrderBy(item => item.Order).ToArray();

            Assert.Equal([0, 1], items.Select(item => item.Order));
            Assert.Equal("Ručak", items[0].Title);
            Assert.Null(items[0].Place);
            Assert.Equal(place.Id, items[1].Place!.Id);
            Assert.Equal(new TimeOnly(9, 30), items[1].StartTime);
            Assert.Equal(90, items[1].DurationMinutes);
            Assert.Equal(TravelMode.Drive, items[1].TravelMode);
            Assert.Equal("Karte", items[1].Notes);
        }
        await DeleteUserAsync(context, user.Id);
        await DeletePlaceAsync(context, place.Id);
    }

    [PostgisFact]
    public async Task Reordering_and_moving_both_ways_is_saved_in_one_go()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = Trip.Plan(user.Id, "Trip", null, 3, 2, [], Now);
        var ids = new[] { "a", "b", "c", "x", "y" }.ToDictionary(
            title => title,
            title => trip.AddItem(title is "x" or "y" ? 3 : 1, placeId: null, new(Title: title), position: null, Now).Id);
        await new TripRepository(context).AddAsync(trip, default);

        await ChangeAsync(trip, tracked =>
        {
            tracked.ReorderDay(1, [ids["c"], ids["b"], ids["a"]], Now);
            tracked.MoveItem(ids["b"], 3, position: 1, Now);
            tracked.MoveItem(ids["x"], 1, position: 0, Now);
        });

        Assert.Equal(["1:x:0", "1:c:1", "1:a:2", "3:b:0", "3:y:1"], await PlanAsync(trip));
        await using (var readContext = CreateContext())
            Assert.Equal(ids.Values.Order(), await readContext.ItineraryItems.Where(item => item.TripDay.TripId == trip.Id).Select(item => item.Id).Order().ToListAsync());
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task Removing_an_item_deletes_its_row_and_closes_the_gap()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripWithItemsAsync(context, user.Id, "a", "b", "c");

        await ChangeAsync(trip, tracked => tracked.RemoveItem(ItemId(trip, "b"), Now));

        Assert.Equal(["1:a:0", "1:c:1"], await PlanAsync(trip));
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task The_next_change_repairs_order_numbers_shared_by_concurrent_requests()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripWithItemsAsync(context, user.Id, "a", "b", "c");
        await context.Database.ExecuteSqlInterpolatedAsync($"UPDATE \"ItineraryItem\" SET \"Order\" = 1 WHERE \"Id\" = {ItemId(trip, "c")}");

        await ChangeAsync(trip, tracked => tracked.AddItem(1, placeId: null, new(Title: "last"), position: null, Now));

        var plan = await PlanAsync(trip);
        Assert.Equal("1:a:0", plan[0]);
        Assert.Equal(["b", "c"], plan[1..3].Select(row => row.Split(':')[1]).Order());
        Assert.Equal("1:last:3", plan[3]);
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task A_day_filled_past_the_limit_by_concurrent_requests_can_still_be_rearranged()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripWithItemsAsync(context, user.Id, Enumerable.Range(1, 14).Select(number => $"{number}").ToArray());
        void AddLast(Trip tracked) => tracked.AddItem(1, placeId: null, new(Title: "last"), position: null, Now);
        await ChangeAsync(trip, AddLast, meanwhile: () => ChangeAsync(trip, AddLast));

        await ChangeAsync(trip, tracked => tracked.MoveItem(ItemId(trip, "1"), 1, position: 15, Now));

        var plan = await PlanAsync(trip);
        Assert.Equal(16, plan.Count);
        Assert.Equal("1:1:15", plan[15]);
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task A_change_that_lost_a_race_is_reported_as_stale()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = await AddTripWithItemsAsync(context, user.Id, "a", "b");
        var removed = ItemId(trip, "b");

        // Another tab removes the item, then its whole day, after this request has read the trip.
        await Assert.ThrowsAsync<StaleItineraryException>(() => ChangeAsync(trip,
            tracked => tracked.ReorderDay(1, [removed, ItemId(trip, "a")], Now),
            () => context.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM \"ItineraryItem\" WHERE \"Id\" = {removed}")));
        await Assert.ThrowsAsync<StaleItineraryException>(() => ChangeAsync(trip,
            tracked => tracked.AddItem(2, placeId: null, new(Title: "late"), position: null, Now),
            () => context.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM \"TripDay\" WHERE \"Id\" = {trip.Days[1].Id}")));

        Assert.Equal(["1:a:0"], await PlanAsync(trip));
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task A_day_that_another_request_has_already_added_is_reported_as_stale()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var trip = Trip.Plan(user.Id, "Trip", null, 2, 2, [], Now);
        await new TripRepository(context).AddAsync(trip, default);
        void AddDay(Trip tracked) => tracked.Reschedule(startDate: null, dayCount: 3, removePlannedDays: false, Now);

        await Assert.ThrowsAsync<StaleItineraryException>(() => ChangeAsync(trip, AddDay, meanwhile: () => ChangeAsync(trip, AddDay)));

        Assert.Equal(3, await context.TripDays.CountAsync(day => day.TripId == trip.Id));
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task Two_requests_that_add_the_same_destination_at_once_both_get_the_trip_with_it()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var sarajevo = await SeededDestinationIdAsync(context, "sarajevo");
        var mostar = await SeededDestinationIdAsync(context, "mostar");
        var trip = Trip.Plan(user.Id, "Trip", null, 2, 2, [sarajevo], Now);
        await new TripRepository(context).AddAsync(trip, default);

        IEnumerable<Guid>? first = null;
        var second = await AddDestinationAsync(trip, mostar, meanwhile: async () => first = await AddDestinationAsync(trip, mostar));

        Assert.Equal([sarajevo, mostar], first);
        Assert.Equal([sarajevo, mostar], second);
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task Two_destinations_added_at_once_both_stay_and_the_next_change_numbers_them_again()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var sarajevo = await SeededDestinationIdAsync(context, "sarajevo");
        var mostar = await SeededDestinationIdAsync(context, "mostar");
        var trebinje = await SeededDestinationIdAsync(context, "trebinje");
        var trip = Trip.Plan(user.Id, "Trip", null, 2, 2, [sarajevo], Now);
        await new TripRepository(context).AddAsync(trip, default);
        Task<List<int>> PositionsAsync() => context.TripDestinations.Where(link => link.TripId == trip.Id)
            .OrderBy(link => link.Position).Select(link => link.Position).ToListAsync();

        var shown = await AddDestinationAsync(trip, mostar, meanwhile: () => AddDestinationAsync(trip, trebinje));

        Assert.Equal([sarajevo, .. new[] { mostar, trebinje }.Order()], shown);
        Assert.Equal([0, 1, 1], await PositionsAsync());
        await ChangeAsync(trip, tracked => tracked.SetDestinations([.. shown!], Now));
        Assert.Equal([0, 1, 2], await PositionsAsync());
        await DeleteUserAsync(context, user.Id);
    }

    [PostgisFact]
    public async Task PlaceExists_knows_only_stored_places()
    {
        await using var context = CreateContext();
        var place = await AddPlaceAsync(context);
        var repository = new TripRepository(context);

        Assert.True(await repository.PlaceExistsAsync(place.Id, default));
        Assert.False(await repository.PlaceExistsAsync(Guid.NewGuid(), default));

        await DeletePlaceAsync(context, place.Id);
    }

    [PostgisFact]
    public async Task Nights_are_saved_and_read_with_their_accommodation()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var first = await AddAccommodationAsync(context, "first");
        var second = await AddAccommodationAsync(context, "second");
        var trip = Trip.Plan(user.Id, "Trip", null, 4, 2, [], Now);
        await new TripRepository(context).AddAsync(trip, default);

        await ChangeAsync(trip, tracked => tracked.SetNights([new(1, first.Id), new(2, first.Id), new(3, first.Id)], Now));
        await ChangeAsync(trip, tracked => tracked.SetNights([new(2, second.Id), new(3, null)], Now.AddHours(1)));

        await using (var readContext = CreateContext())
        {
            var details = await new TripRepository(readContext).GetDetailsAsync(trip.Id, user.Id, default);
            var days = details!.Days.OrderBy(day => day.DayNumber).ToArray();

            Assert.Equal(["Trip test first", "Trip test second", null, null], days.Select(day => day.Accommodation?.Name));
            Assert.Equal((43.859, 18.429), (days[0].Accommodation!.Location.Y, days[0].Accommodation!.Location.X));
            Assert.Equal(Now.AddHours(1), details.UpdatedAt);
            Assert.Empty(readContext.ChangeTracker.Entries());
        }

        // Shortening takes the nights with the days, and the trip can still be deleted with its user.
        await ChangeAsync(trip, tracked => tracked.Reschedule(null, 1, removePlannedDays: false, Now));
        Assert.Equal([first.Id], await context.TripDays.Where(day => day.TripId == trip.Id).Select(day => day.AccommodationId).ToListAsync());
        await DeleteUserAsync(context, user.Id);
        await DeleteAccommodationsAsync(context, first, second);
    }

    [PostgisFact]
    public async Task An_accommodation_that_is_a_night_of_a_trip_cannot_be_deleted()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var hotel = await AddAccommodationAsync(context, "kept");
        var trip = Trip.Plan(user.Id, "Trip", null, 2, 2, [], Now);
        trip.SetNights([new(1, hotel.Id)], Now);
        await new TripRepository(context).AddAsync(trip, default);

        var exception = await Assert.ThrowsAsync<PostgresException>(() => DeleteAccommodationsAsync(context, hotel));

        // The code of a refused delete changed between versions of Postgres; the constraint is what matters.
        Assert.Equal("FK_TripDay_Accommodation_AccommodationId", exception.ConstraintName);
        await DeleteUserAsync(context, user.Id);
        await DeleteAccommodationsAsync(context, hotel);
    }

    [PostgisFact]
    public async Task AccommodationsExist_needs_every_one_of_them_and_takes_a_hidden_one()
    {
        await using var context = CreateContext();
        var hotel = await AddAccommodationAsync(context, "shown");
        var hidden = await AddAccommodationAsync(context, "hidden", isActive: false);
        var repository = new TripRepository(context);

        Assert.True(await repository.AccommodationsExistAsync([hotel.Id, hidden.Id], default));
        Assert.True(await repository.AccommodationsExistAsync([], default));
        Assert.False(await repository.AccommodationsExistAsync([hotel.Id, Guid.NewGuid()], default));

        await DeleteAccommodationsAsync(context, hotel, hidden);
    }

    [PostgisFact]
    public async Task Database_rejects_inconsistent_itinerary_rows()
    {
        await using var context = CreateContext();
        var user = await AddUserAsync(context);
        var place = await AddPlaceAsync(context);
        var trip = Trip.Plan(user.Id, "Trip", null, 1, 2, [], Now);
        await new TripRepository(context).AddAsync(trip, default);
        Task<int> Insert(Guid? placeId, string? title, int? minutes = null, string? mode = null) => context.Database.ExecuteSqlInterpolatedAsync(
            $"INSERT INTO \"ItineraryItem\" (\"Id\", \"TripDayId\", \"Order\", \"PlaceId\", \"Title\", \"DurationMinutes\", \"TravelMode\") VALUES ({Guid.NewGuid()}, {trip.Days[0].Id}, 0, {placeId}, {title}, {minutes}, {mode})");

        await Insert(place.Id, null, 5, "walk");
        await Insert(null, "Ručak", 720);
        await AssertCheckViolationAsync("CK_ItineraryItem_PlaceOrTitle", () => Insert(null, null));
        await AssertCheckViolationAsync("CK_ItineraryItem_PlaceOrTitle", () => Insert(place.Id, "Ručak"));
        await AssertCheckViolationAsync("CK_ItineraryItem_Duration", () => Insert(null, "Ručak", 4));
        await AssertCheckViolationAsync("CK_ItineraryItem_Duration", () => Insert(null, "Ručak", 721));
        await AssertCheckViolationAsync("CK_ItineraryItem_TravelMode", () => Insert(place.Id, null, mode: "fly"));
        await AssertCheckViolationAsync("CK_ItineraryItem_TravelMode", () => Insert(null, "Ručak", mode: "walk"));

        await DeleteUserAsync(context, user.Id);
        await DeletePlaceAsync(context, place.Id);
    }

    /// <summary>One request: reads the trip for update, changes it and saves. <paramref name="meanwhile"/> runs before the save.</summary>
    private static async Task ChangeAsync(Trip trip, Action<Trip> change, Func<Task>? meanwhile = null)
    {
        await using var context = CreateContext();
        var repository = new TripRepository(context);
        var tracked = await repository.FindForUpdateAsync(trip.Id, trip.UserId, default);
        change(tracked!);
        if (meanwhile is not null)
            await meanwhile();
        await repository.SaveChangesAsync(default);
    }

    /// <summary>
    /// One request to add a destination, from the service down to the database; the destinations it answers with.
    /// <paramref name="meanwhile"/> runs after it has read the trip and before it writes.
    /// </summary>
    private static async Task<List<Guid>?> AddDestinationAsync(Trip trip, Guid destinationId, Func<Task>? meanwhile = null)
    {
        await using var context = CreateContext(meanwhile);
        var details = await new TripService(new TripRepository(context), TimeProvider.System)
            .AddDestinationAsync(trip.UserId, trip.Id, new AddTripDestinationRequest(destinationId), default);
        return details?.Destinations.Select(destination => destination.Id).ToList();
    }

    /// <summary>The stored plan as "day:title:order" rows.</summary>
    private static async Task<List<string>> PlanAsync(Trip trip)
    {
        await using var context = CreateContext();
        var rows = await context.ItineraryItems.Where(item => item.TripDay.TripId == trip.Id)
            .OrderBy(item => item.TripDay.DayNumber).ThenBy(item => item.Order)
            .Select(item => new { item.TripDay.DayNumber, item.Title, item.Order }).ToListAsync();
        return rows.Select(row => $"{row.DayNumber}:{row.Title}:{row.Order}").ToList();
    }

    private static async Task<Trip> AddTripWithItemsAsync(ApplicationDbContext context, Guid userId, params string[] titles)
    {
        var trip = Trip.Plan(userId, "Trip", null, 2, 2, [], Now);
        foreach (var title in titles)
            trip.AddItem(1, placeId: null, new(Title: title), position: null, Now);
        await new TripRepository(context).AddAsync(trip, default);
        return trip;
    }

    private static Guid ItemId(Trip trip, string title) =>
        trip.Days.SelectMany(day => day.ItineraryItems).Single(item => item.Title == title).Id;

    private static async Task<Trip> AddFullTripAsync(ApplicationDbContext context, Guid userId, Guid placeId)
    {
        var sarajevo = await SeededDestinationIdAsync(context, "sarajevo");
        var trip = Trip.Plan(userId, "Trip", new DateOnly(2027, 5, 12), 2, 2, [sarajevo], Now);
        trip.AddItem(2, placeId, new(), position: null, Now);
        await new TripRepository(context).AddAsync(trip, default);
        context.Expenses.Add(Expense.Create(trip.Id, ExpenseCategory.Food, 12.50m, "Trip repository test", Now));
        await context.SaveChangesAsync();
        return trip;
    }

    private static async Task AssertTripRowsAreGoneAsync(Trip trip)
    {
        await using var readContext = CreateContext();
        var itemIds = trip.Days.SelectMany(day => day.ItineraryItems).Select(item => item.Id).ToArray();
        var dayIds = trip.Days.Select(day => day.Id).ToArray();

        Assert.Equal(0, await readContext.Trips.CountAsync(saved => saved.Id == trip.Id));
        Assert.Equal(0, await readContext.TripDays.CountAsync(day => dayIds.Contains(day.Id)));
        Assert.Equal(0, await readContext.ItineraryItems.CountAsync(item => itemIds.Contains(item.Id)));
        Assert.Equal(0, await readContext.Expenses.CountAsync(expense => expense.TripId == trip.Id));
        Assert.Equal(0, await readContext.TripDestinations.CountAsync(link => link.TripId == trip.Id));
    }

    // The date and number literals are fixed test values; the ids go in as parameters.
    private static Task<int> InsertTripAsync(ApplicationDbContext context, Guid userId, string startDate, string endDate, int dayCount, int travelers)
    {
        var sql = "INSERT INTO \"Trip\" (\"Id\", \"UserId\", \"Title\", \"StartDate\", \"EndDate\", \"DayCount\", \"Travelers\") "
            + $"VALUES ({{0}}, {{1}}, 'Raw', {startDate}, {endDate}, {dayCount}, {travelers})";
        return context.Database.ExecuteSqlRawAsync(sql, Guid.NewGuid(), userId);
    }

    private static async Task AssertCheckViolationAsync(string constraint, Func<Task> insert)
    {
        var exception = await Assert.ThrowsAsync<PostgresException>(insert);
        Assert.Equal(PostgresErrorCodes.CheckViolation, exception.SqlState);
        Assert.Equal(constraint, exception.ConstraintName);
    }

    private static async Task<Place> AddPlaceAsync(ApplicationDbContext context)
    {
        var sarajevo = await SeededDestinationIdAsync(context, "sarajevo");
        var place = new Place
        {
            Id = Guid.NewGuid(), DestinationLinks = [new() { DestinationId = sarajevo, IsManual = true }], Name = "Trip repository test place",
            Category = "attraction", Source = "manual", Location = new Point(18.429, 43.859) { SRID = 4326 }
        };
        context.Places.Add(place);
        await context.SaveChangesAsync();
        return place;
    }

    private static async Task<Accommodation> AddAccommodationAsync(ApplicationDbContext context, string name, bool isActive = true)
    {
        var accommodation = new Accommodation
        {
            Id = Guid.NewGuid(), DestinationId = await SeededDestinationIdAsync(context, "sarajevo"), ManualKey = $"trip-test-{Guid.NewGuid():N}",
            Name = $"Trip test {name}", IsActive = isActive, Type = AccommodationType.Hotel, Location = new Point(18.429, 43.859) { SRID = 4326 },
            Address = "Ulica 1", DescriptionBs = "Opis bs", DescriptionEn = "Opis en", PriceMinKM = 100, PriceMaxKM = 150,
            PriceCheckedOn = new(2026, 12, 26), PriceSourceUrl = "https://example.com/p", ContactLink = "https://example.com/"
        };
        context.Accommodations.Add(accommodation);
        await context.SaveChangesAsync();
        return accommodation;
    }

    private static async Task DeleteAccommodationsAsync(ApplicationDbContext context, params Accommodation[] accommodations)
    {
        foreach (var accommodation in accommodations)
            await context.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM \"Accommodation\" WHERE \"Id\" = {accommodation.Id}");
    }

    private static ApplicationDbContext CreateContext(Func<Task>? beforeSave = null) => new(new DbContextOptionsBuilder<ApplicationDbContext>()
        .UseNpgsql(Environment.GetEnvironmentVariable("TEST_POSTGIS_CONNECTION"), options => options.UseNetTopologySuite())
        .AddInterceptors(new BeforeSave(beforeSave)).Options);

    private sealed class BeforeSave(Func<Task>? run) : SaveChangesInterceptor
    {
        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (run is not null)
                await run();
            return result;
        }
    }

    // A fixed seeded destination, not an arbitrary row: other test classes commit and delete temporary destinations.
    private static Task<Guid> SeededDestinationIdAsync(ApplicationDbContext context, string slug) =>
        context.Destinations.Where(destination => destination.Slug == slug).Select(destination => destination.Id).SingleAsync();

    private static async Task<User> AddUserAsync(ApplicationDbContext context)
    {
        var user = new User { Id = Guid.NewGuid(), Email = $"trip-{Guid.NewGuid():N}@example.test", PasswordHash = "hash", DisplayName = "Trip test" };
        context.Users.Add(user);
        await context.SaveChangesAsync();
        return user;
    }

    private static async Task DeleteUserAsync(ApplicationDbContext context, params Guid[] userIds)
    {
        foreach (var userId in userIds)
            await context.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM \"User\" WHERE \"Id\" = {userId}");
    }

    private static Task<int> DeletePlaceAsync(ApplicationDbContext context, Guid placeId) =>
        context.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM \"Place\" WHERE \"Id\" = {placeId}");
}
