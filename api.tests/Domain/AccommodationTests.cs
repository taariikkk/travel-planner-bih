using TravelPlanner.Api.Domain.Entities;
using Xunit;

namespace TravelPlanner.Api.Tests.Domain;

public sealed class AccommodationTests
{
    [Fact]
    public void Every_type_has_a_key_that_reads_back()
    {
        Assert.Equal(
            ["hotel", "guesthouse", "hostel", "apartment", "chalet"],
            AccommodationTypes.All.Select(AccommodationTypes.NameOf));
        Assert.Equal(Enum.GetValues<AccommodationType>(), AccommodationTypes.All);
        Assert.All(AccommodationTypes.All, type =>
        {
            Assert.True(AccommodationTypes.TryParse(AccommodationTypes.NameOf(type), out var parsed));
            Assert.Equal(type, parsed);
        });
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Hotel")]
    [InlineData("pansion")]
    [InlineData("0")]
    public void Anything_else_is_not_a_type(string? name) =>
        Assert.False(AccommodationTypes.TryParse(name, out _));
}
