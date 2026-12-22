using TravelPlanner.Api.Domain.Entities;
using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Services;
using Xunit;

namespace TravelPlanner.Api.Tests.Application;

public sealed class DestinationPresentationTests
{
    [Fact]
    public void ImageAttribution_needs_the_full_credit_and_carries_the_licence_url()
    {
        var destination = new Destination
        {
            ImageUrl = "https://images.unsplash.com/photo-1", ImageAuthor = "Kenneth Sonntag", ImageLicense = "Unsplash License",
            ImageSourceUrl = "https://unsplash.com/photos/XVv47YyUBXM", ImageLicenseUrl = "https://unsplash.com/license"
        };

        Assert.Equal(new ImageAttributionResponse("Kenneth Sonntag", "Unsplash License", "https://unsplash.com/photos/XVv47YyUBXM",
            "https://unsplash.com/license"), DestinationPresentation.ImageAttribution(destination));

        destination.ImageAuthor = " ";
        Assert.Null(DestinationPresentation.ImageAttribution(destination));
    }

    [Fact]
    public void DailyBudget_is_null_without_a_total_and_keeps_the_optional_parts()
    {
        Assert.Null(DestinationPresentation.DailyBudget(new Destination()));

        var budget = DestinationPresentation.DailyBudget(new Destination
        {
            DailyBudgetMinKm = 45, DailyBudgetMaxKm = 80, DailyMealsMinKm = 35, DailyMealsMaxKm = 55,
            DailyBudgetExcludes = ["accommodation", "transport"]
        })!;

        Assert.Equal(new KmRangeResponse(45, 80), budget.Total);
        Assert.Equal(new KmRangeResponse(35, 55), budget.MealsAndDrinks);
        Assert.Null(budget.Admissions);
        Assert.Equal(["accommodation", "transport"], budget.Excludes);
    }
}
