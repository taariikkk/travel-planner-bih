using System.Security.Claims;

namespace TravelPlanner.WebAPI.Endpoints;

internal static class ClaimsPrincipalExtensions
{
    /// <summary>Reads the signed-in user's id from the token (mapped NameIdentifier, or the raw "sub" claim).</summary>
    internal static bool TryGetUserId(this ClaimsPrincipal principal, out Guid userId) =>
        Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier) ?? principal.FindFirstValue("sub"), out userId);
}
