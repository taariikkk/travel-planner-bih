using Microsoft.EntityFrameworkCore;
using Npgsql;
using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Api.Infrastructure.Persistence;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using TravelPlanner.Application.Services;

namespace TravelPlanner.Infrastructure.Repositories;

public sealed class SavedPlaceRepository(ApplicationDbContext context) : ISavedPlaceRepository
{
    public async Task<SavedPlace?> AddAsync(SavedPlace savedPlace, CancellationToken cancellationToken)
    {
        var existing = await FindExistingAsync(savedPlace.UserId, savedPlace.DestinationId, savedPlace.PlaceId, cancellationToken);
        if (existing is not null)
            return existing;
        if (!await TargetExistsAsync(savedPlace, cancellationToken))
            return null;

        await context.SavedPlaces.AddAsync(savedPlace, cancellationToken);
        try
        {
            await context.SaveChangesAsync(cancellationToken);
            return savedPlace;
        }
        catch (DbUpdateException exception)
        {
            context.Entry(savedPlace).State = EntityState.Detached;
            // The target was deleted between the check and the insert.
            if (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.ForeignKeyViolation })
                return null;

            // The partial unique indexes also make concurrent requests idempotent.
            var concurrentSavedPlace = await FindExistingAsync(savedPlace.UserId, savedPlace.DestinationId, savedPlace.PlaceId, cancellationToken);
            if (concurrentSavedPlace is not null)
                return concurrentSavedPlace;

            throw;
        }
    }

    public async Task<bool> RemoveAsync(Guid id, Guid userId, CancellationToken cancellationToken)
    {
        // Ownership is part of the query: another user's record is indistinguishable from a missing one.
        var savedPlace = await context.SavedPlaces.SingleOrDefaultAsync(place => place.Id == id && place.UserId == userId, cancellationToken);
        if (savedPlace is null)
            return false;

        context.SavedPlaces.Remove(savedPlace);
        await context.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<IReadOnlyList<SavedPlaceResponse>> ListForUserAsync(Guid userId, CancellationToken cancellationToken)
    {
        // A place can belong to several destinations. The nearest one names it, and a record that is not a destination
        // (a municipality, a station) only when there is no other.
        var rows = await context.Database.SqlQuery<SavedPlaceRow>($"""
            SELECT s."Id", s."DestinationId", s."PlaceId", s."CreatedAt",
                   p."Name" AS "PlaceName", p."Category" AS "PlaceCategory",
                   ST_Y(p."Location") AS "PlaceLatitude", ST_X(p."Location") AS "PlaceLongitude",
                   d."Id" AS "NearestId", d."Slug", d."Name", d."Type", d."Region", d."Latitude", d."Longitude",
                   d."ImageUrl", d."ImageAuthor", d."ImageLicense", d."ImageSourceUrl", d."ImageLicenseUrl"
            FROM "SavedPlace" AS s
            LEFT JOIN "Place" AS p ON p."Id" = s."PlaceId"
            LEFT JOIN "Destination" AS d ON d."Id" = COALESCE(s."DestinationId", (
                SELECT o."Id"
                FROM "DestinationPlace" AS link JOIN "Destination" AS o ON o."Id" = link."DestinationId"
                WHERE link."PlaceId" = s."PlaceId"
                ORDER BY o."IsDestination" DESC,
                         ST_Distance(p."Location"::geography, ST_SetSRID(ST_MakePoint(o."Longitude", o."Latitude"), 4326)::geography),
                         o."Name", o."Id"
                LIMIT 1))
            WHERE s."UserId" = {userId}
            ORDER BY s."CreatedAt" DESC, s."Id"
            """).ToListAsync(cancellationToken);
        return rows.Select(row => row.ToResponse()).ToList();
    }

    public Task<bool> ExistsForDestinationAsync(Guid userId, Guid destinationId, CancellationToken cancellationToken) =>
        context.SavedPlaces.AnyAsync(place => place.UserId == userId && place.DestinationId == destinationId, cancellationToken);

    public Task<bool> ExistsForPlaceAsync(Guid userId, Guid placeId, CancellationToken cancellationToken) =>
        context.SavedPlaces.AnyAsync(place => place.UserId == userId && place.PlaceId == placeId, cancellationToken);

    private Task<bool> TargetExistsAsync(SavedPlace savedPlace, CancellationToken cancellationToken) =>
        savedPlace.DestinationId is { } destinationId
            ? context.Destinations.AnyAsync(destination => destination.Id == destinationId, cancellationToken)
            : context.Places.AnyAsync(place => place.Id == savedPlace.PlaceId, cancellationToken);

    private Task<SavedPlace?> FindExistingAsync(Guid userId, Guid? destinationId, Guid? placeId, CancellationToken cancellationToken) =>
        destinationId is { } destination
            ? context.SavedPlaces.SingleOrDefaultAsync(savedPlace => savedPlace.UserId == userId && savedPlace.DestinationId == destination, cancellationToken)
            : context.SavedPlaces.SingleOrDefaultAsync(savedPlace => savedPlace.UserId == userId && savedPlace.PlaceId == placeId, cancellationToken);

    private sealed class SavedPlaceRow
    {
        public Guid Id { get; init; }
        public Guid? DestinationId { get; init; }
        public Guid? PlaceId { get; init; }
        public DateTimeOffset CreatedAt { get; init; }
        public string? PlaceName { get; init; }
        public string? PlaceCategory { get; init; }
        public double? PlaceLatitude { get; init; }
        public double? PlaceLongitude { get; init; }
        public Guid? NearestId { get; init; }
        public string? Slug { get; init; }
        public string? Name { get; init; }
        public string? Type { get; init; }
        public string? Region { get; init; }
        public double? Latitude { get; init; }
        public double? Longitude { get; init; }
        public string? ImageUrl { get; init; }
        public string? ImageAuthor { get; init; }
        public string? ImageLicense { get; init; }
        public string? ImageSourceUrl { get; init; }
        public string? ImageLicenseUrl { get; init; }

        public SavedPlaceResponse ToResponse() => new(Id, DestinationId, PlaceId, CreatedAt, Place(), Nearest());

        private TripPlaceResponse? Place() =>
            this is { PlaceId: { } id, PlaceName: { } name, PlaceCategory: { } category, PlaceLatitude: { } latitude, PlaceLongitude: { } longitude }
                ? new(id, name, category, latitude, longitude)
                : null;

        private TripDestinationResponse? Nearest()
        {
            if (this is not { NearestId: { } id, Slug: { } slug, Name: { } name, Type: { } type, Region: { } region }) return null;
            // A photo without complete attribution is never shown, so both stay null together.
            var attribution = DestinationPresentation.ImageAttribution(ImageUrl, ImageAuthor, ImageLicense, ImageSourceUrl, ImageLicenseUrl);
            return new(id, slug, name, type, region, Latitude, Longitude, attribution is null ? null : ImageUrl, attribution);
        }
    }
}
