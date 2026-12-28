using TravelPlanner.Api.Domain.Entities;
using Xunit;

namespace TravelPlanner.Api.Tests.Domain;

public sealed class ShareLinkTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 28, 10, 0, 0, TimeSpan.Zero);

    [Fact]
    public void A_link_knows_its_trip_its_permission_and_when_it_was_made()
    {
        var tripId = Guid.NewGuid();

        var link = ShareLink.Create(tripId, ShareLinkPermission.Read, Now);

        Assert.NotEqual(Guid.Empty, link.Id);
        Assert.Equal((tripId, ShareLinkPermission.Read, Now), (link.TripId, link.Permission, link.CreatedAt));
    }

    [Fact]
    public void A_token_is_22_url_safe_characters_and_never_the_same()
    {
        var tripId = Guid.NewGuid();

        var tokens = Enumerable.Range(0, 200).Select(_ => ShareLink.Create(tripId, ShareLinkPermission.Read, Now).Token).ToList();

        Assert.All(tokens, token => Assert.Matches("^[A-Za-z0-9_-]{22}$", token));
        Assert.All(tokens, token => Assert.True(ShareLink.IsToken(token)));
        Assert.Equal(tokens.Count, tokens.Distinct().Count());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("abcdefghijklmnopqrstu")]
    [InlineData("abcdefghijklmnopqrstuvw")]
    [InlineData("abcdefghijklmnopqrstu=")]
    [InlineData("abcdefghijklmnopqrst+/")]
    [InlineData("abcdefghijklmnopqrstuč")]
    [InlineData("abcdefghijklmnopqrstu\n")]
    public void Anything_else_is_not_a_token(string? value) => Assert.False(ShareLink.IsToken(value));

    [Fact]
    public void An_unknown_permission_is_refused() =>
        Assert.Throws<ArgumentOutOfRangeException>(() => ShareLink.Create(Guid.NewGuid(), (ShareLinkPermission)7, Now));
}
