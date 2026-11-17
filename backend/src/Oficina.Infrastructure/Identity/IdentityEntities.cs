using Microsoft.AspNetCore.Identity;

namespace Oficina.Infrastructure.Identity;

/// <summary>
/// Login account. Kept in Infrastructure (Identity is a framework concern); the domain refers to
/// users only by id, plus a name snapshot where history must stay readable (e.g. work order history).
/// </summary>
public sealed class ApplicationUser : IdentityUser<Guid>
{
    public ApplicationUser() => Id = Guid.CreateVersion7();

    public string FullName { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset? LastLoginAt { get; set; }
}

public sealed class ApplicationRole : IdentityRole<Guid>
{
    public ApplicationRole() => Id = Guid.CreateVersion7();
    public ApplicationRole(string name) : this() => Name = name;
}

/// <summary>
/// Opaque refresh token, stored only as a SHA-256 hash. Rotated on every use; presenting a token that
/// was already rotated (reuse) revokes the whole family, which limits the damage of a stolen token.
/// </summary>
public sealed class RefreshToken
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public Guid FamilyId { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset ExpiresAt { get; set; }
    public DateTimeOffset? RevokedAt { get; set; }
    public string? RevocationReason { get; set; }
}

public static class RevocationReasons
{
    /// <summary>Replaced by a newer token in a normal refresh.</summary>
    public const string Rotated = "rotated";
    /// <summary>Logout, reuse detection, deactivation or password reset.</summary>
    public const string Revoked = "revoked";
}
