using System.ComponentModel.DataAnnotations;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Tests.Fakes;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Exceptions;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

/// <summary>The accommodation of each night through <see cref="TripService"/>.</summary>
public sealed class TripNightsServiceTests
{
    private static readonly Guid UserId = Guid.NewGuid();
    private static readonly Guid OtherUserId = Guid.NewGuid();

    private readonly InMemoryTripRepository repository = new();
    private readonly TripService service;

    public TripNightsServiceTests() => service = new TripService(repository, TimeProvider.System);

    [Fact]
    public async Task SetNights_returns_the_trip_with_the_accommodation_of_each_night()
    {
        var trip = await PlanAsync();
        var hotel = repository.AddAccommodation("Hotel Europe", 43.8593);

        var details = await service.SetNightsAsync(UserId, trip, Nights((1, hotel), (2, hotel)), default);

        Assert.Equal([hotel, hotel, null], details!.Days.Select(day => day.Accommodation?.Id));
        Assert.Equal(new TripAccommodationResponse(hotel, "Hotel Europe", "hotel", 43.8593, 18.4297), details.Days[0].Accommodation);
    }

    [Fact]
    public async Task SetNights_without_an_accommodation_clears_the_night()
    {
        var trip = await PlanAsync();
        var hotel = repository.AddAccommodation("Hotel Europe");
        await service.SetNightsAsync(UserId, trip, Nights((1, hotel), (2, hotel)), default);

        var details = await service.SetNightsAsync(UserId, trip, Nights((1, null)), default);

        Assert.Equal([null, hotel, null], details!.Days.Select(day => day.Accommodation?.Id));
    }

    [Fact]
    public async Task An_accommodation_that_is_no_longer_offered_can_still_be_a_night()
    {
        // Undoing a change brings back what the trip had, also when the hotel has left its file in the meantime.
        var trip = await PlanAsync();
        var hotel = repository.AddAccommodation("Hotel Europe", isActive: false);

        var details = await service.SetNightsAsync(UserId, trip, Nights((1, hotel)), default);

        Assert.Equal(hotel, details!.Days[0].Accommodation!.Id);
    }

    [Fact]
    public async Task SetNights_needs_every_night_once_with_its_day()
    {
        var trip = await PlanAsync();
        var hotel = repository.AddAccommodation("Hotel Europe");

        await RejectsAsync(trip, new(null));
        await RejectsAsync(trip, new([]));
        await RejectsAsync(trip, new([null!]));
        await RejectsAsync(trip, new([new(null, hotel)]));
        await RejectsAsync(trip, Nights((1, hotel), (1, null)));
        await RejectsAsync(trip, new(Enumerable.Range(1, 31).Select(day => new SetTripNightRequest(day, null)).ToList()));
        Assert.All(repository.Stored(trip).Days, day => Assert.Null(day.AccommodationId));
    }

    [Fact]
    public async Task SetNights_reports_an_unknown_day_and_an_unknown_accommodation_and_changes_nothing()
    {
        var trip = await PlanAsync();
        var hotel = repository.AddAccommodation("Hotel Europe");
        var writes = repository.Writes;

        await Assert.ThrowsAsync<UnknownTripDayException>(() => service.SetNightsAsync(UserId, trip, Nights((3, hotel), (4, hotel)), default));
        await Assert.ThrowsAsync<UnknownAccommodationException>(() => service.SetNightsAsync(UserId, trip, Nights((1, hotel), (2, Guid.NewGuid())), default));

        Assert.All(repository.Stored(trip).Days, day => Assert.Null(day.AccommodationId));
        Assert.Equal(writes, repository.Writes);
    }

    [Fact]
    public async Task Another_users_trip_is_not_found_and_stays_untouched()
    {
        var trip = await PlanAsync();
        var hotel = repository.AddAccommodation("Hotel Europe");
        var writes = repository.Writes;

        Assert.Null(await service.SetNightsAsync(OtherUserId, trip, Nights((1, hotel)), default));
        Assert.Null(await service.SetNightsAsync(UserId, Guid.NewGuid(), Nights((1, hotel)), default));

        Assert.Equal(writes, repository.Writes);
    }

    private static SetTripNightsRequest Nights(params (int Day, Guid? Accommodation)[] nights) =>
        new(nights.Select(night => new SetTripNightRequest(night.Day, night.Accommodation)).ToList());

    private Task RejectsAsync(Guid trip, SetTripNightsRequest request) =>
        Assert.ThrowsAsync<ValidationException>(() => service.SetNightsAsync(UserId, trip, request, default));

    private async Task<Guid> PlanAsync() =>
        (await service.CreateAsync(UserId, new CreateTripRequest("Sarajevo", null, 3, 2, []), default)).Id;
}
