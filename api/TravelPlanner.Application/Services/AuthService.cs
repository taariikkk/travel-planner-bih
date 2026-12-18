using TravelPlanner.Application.DTOs;
using TravelPlanner.Application.Interfaces;
using TravelPlanner.Application.Exceptions;
using System.ComponentModel.DataAnnotations;
using TravelPlanner.Api.Domain.Entities;

namespace TravelPlanner.Application.Services;

public sealed class AuthService(IUserRepository users, IPasswordHasher passwordHasher, IJwtTokenService tokens) : IAuthService
{
    internal const int MaxEmailLength = 254;
    internal const int MaxPasswordLength = 128;
    internal const int MaxDisplayNameLength = 100;
    internal const int MaxPreferences = 20;
    internal const int MaxPreferenceLength = 50;

    // Hash verified when the email is unknown, so login takes the same time either way
    // and response timing does not reveal which emails are registered.
    private static string? unknownUserHash;

    public async Task<AuthResponse> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken)
    {
        ValidateRegistration(request);
        var email = NormalizeEmail(request.Email);
        if (await users.GetByEmailAsync(email, cancellationToken) is not null)
        {
            throw new DuplicateEmailException();
        }

        var user = new User { Id = Guid.NewGuid(), Email = email, PasswordHash = passwordHasher.Hash(request.Password), DisplayName = request.DisplayName.Trim(), CreatedAt = DateTimeOffset.UtcNow };
        await users.AddAsync(user, cancellationToken);
        await users.SaveChangesAsync(cancellationToken);
        return CreateAuthResponse(user);
    }

    public async Task<AuthResponse?> LoginAsync(LoginRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password)
            || request.Email.Length > MaxEmailLength || request.Password.Length > MaxPasswordLength)
        {
            return null;
        }

        var user = await users.GetByEmailAsync(NormalizeEmail(request.Email), cancellationToken);
        if (user is null)
        {
            unknownUserHash ??= passwordHasher.Hash(Guid.NewGuid().ToString("N"));
            passwordHasher.Verify(request.Password, unknownUserHash);
            return null;
        }

        return passwordHasher.Verify(request.Password, user.PasswordHash) ? CreateAuthResponse(user) : null;
    }

    public async Task<UserResponse?> GetProfileAsync(Guid userId, CancellationToken cancellationToken) =>
        (await users.GetByIdAsync(userId, cancellationToken)) is { } user ? ToResponse(user) : null;

    public async Task<UserResponse?> UpdateProfileAsync(Guid userId, UpdateProfileRequest request, CancellationToken cancellationToken)
    {
        ValidateDisplayName(request.DisplayName);
        ValidatePreferences(request.Preferences);
        var user = await users.GetByIdAsync(userId, cancellationToken);
        if (user is null) return null;
        user.DisplayName = request.DisplayName.Trim();
        user.Preferences = request.Preferences ?? [];
        await users.SaveChangesAsync(cancellationToken);
        return ToResponse(user);
    }

    private AuthResponse CreateAuthResponse(User user)
    {
        var token = tokens.CreateToken(user.Id, user.Email, user.DisplayName, DateTimeOffset.UtcNow);
        return new AuthResponse(token.Value, token.ExpiresAt, ToResponse(user));
    }

    private static void ValidateRegistration(RegisterRequest request)
    {
        if (request.Email is null || request.Email.Length > MaxEmailLength || !new EmailAddressAttribute().IsValid(request.Email))
            throw new ValidationException("A valid email is required.");
        ValidateDisplayName(request.DisplayName);
        if (request.Password is null || request.Password.Length < 8) throw new ValidationException("Password must contain at least 8 characters.");
        if (request.Password.Length > MaxPasswordLength)
            throw new ValidationException($"Password can contain at most {MaxPasswordLength} characters.");
    }

    private static void ValidateDisplayName(string? displayName)
    {
        if (string.IsNullOrWhiteSpace(displayName)) throw new ValidationException("Display name is required.");
        if (displayName.Trim().Length > MaxDisplayNameLength)
            throw new ValidationException($"Display name can contain at most {MaxDisplayNameLength} characters.");
    }

    private static void ValidatePreferences(IReadOnlyCollection<string>? preferences)
    {
        if (preferences is null) return;
        if (preferences.Count > MaxPreferences)
            throw new ValidationException($"At most {MaxPreferences} preferences are allowed.");
        if (preferences.Any(preference => string.IsNullOrWhiteSpace(preference) || preference.Length > MaxPreferenceLength))
            throw new ValidationException($"Each preference must contain 1-{MaxPreferenceLength} characters.");
    }

    private static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();
    private static UserResponse ToResponse(User user) => new(user.Id, user.Email, user.DisplayName, user.CreatedAt, user.Preferences);
}
