using System.Buffers.Text;
using System.Security.Cryptography;

namespace TravelPlanner.Api.Domain.Entities;

/// <summary>What the holder of a link may do. Only <see cref="Read"/> is issued; <see cref="Edit"/> is reserved for V2.</summary>
public enum ShareLinkPermission
{
    Read,
    Edit,
}

/// <summary>
/// Shows a trip to whoever holds its token. The token is the whole permission, so it must never be logged. It is stored
/// readable only so that the owner can copy the same link again.
/// </summary>
public sealed class ShareLink
{
    /// <summary>128 random bits in base64url.</summary>
    public const int TokenLength = 22;
    private const int TokenBytes = 16;

    private ShareLink()
    {
    }

    public Guid Id { get; private set; }
    public Guid TripId { get; private set; }
    public string Token { get; private set; } = string.Empty;
    public ShareLinkPermission Permission { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public Trip Trip { get; private set; } = null!;

    public static ShareLink Create(Guid tripId, ShareLinkPermission permission, DateTimeOffset now)
    {
        if (!Enum.IsDefined(permission))
            throw new ArgumentOutOfRangeException(nameof(permission), permission, "Unknown share link permission.");

        return new ShareLink
        {
            Id = Guid.NewGuid(),
            TripId = tripId,
            Token = Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(TokenBytes)),
            Permission = permission,
            CreatedAt = now,
        };
    }

    /// <summary>Whether the text has the shape of a token, so that anything else is refused before the database.</summary>
    public static bool IsToken(string? value) =>
        value is { Length: TokenLength } && value.All(character => char.IsAsciiLetterOrDigit(character) || character is '-' or '_');
}
