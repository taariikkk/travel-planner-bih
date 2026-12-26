using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;

namespace TravelPlanner.Application.Services;

public sealed class AccommodationService(IHotelProvider hotels, IDestinationRepository destinations) : IAccommodationService
{
    public async Task<IReadOnlyList<AccommodationResponse>?> GetByDestinationAsync(Guid destinationId, CancellationToken cancellationToken)
    {
        if (await destinations.FindCentreAsync(destinationId, cancellationToken) is not { } centre) return null;
        var found = await hotels.SearchAsync(new HotelQuery(destinationId, centre.Latitude, centre.Longitude), cancellationToken);
        return found
            .OrderBy(hotel => hotel.PriceMinKm).ThenBy(hotel => hotel.PriceMaxKm).ThenBy(hotel => hotel.Name, StringComparer.Ordinal)
            .Select(ToResponse).ToArray();
    }

    private static AccommodationResponse ToResponse(HotelData hotel)
    {
        // A photo without complete attribution is never shown, so the photo, its credit and its description go together.
        var credit = DestinationPresentation.ImageAttribution(
            hotel.ImageUrl, hotel.ImageAuthor, hotel.ImageLicense, hotel.ImageSourceUrl, hotel.ImageLicenseUrl);
        return new AccommodationResponse(
            hotel.Id, hotel.Name, AccommodationTypes.NameOf(hotel.Type), hotel.Latitude, hotel.Longitude, hotel.Address,
            hotel.DescriptionBs, hotel.DescriptionEn,
            new PricePerNightResponse(hotel.PriceMinKm, hotel.PriceMaxKm, hotel.PriceIsApproximate, hotel.PriceCheckedOn, hotel.PriceSourceUrl),
            hotel.ContactLink, hotel.Phone, hotel.DistanceKm,
            credit is null ? null : hotel.ImageUrl, credit,
            credit is null ? null : hotel.ImageAltBs, credit is null ? null : hotel.ImageAltEn,
            hotel.ExternalId is null ? null : $"https://www.openstreetmap.org/{hotel.ExternalId}");
    }
}
