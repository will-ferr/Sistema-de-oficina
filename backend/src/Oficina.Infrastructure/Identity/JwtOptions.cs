using System.ComponentModel.DataAnnotations;

namespace Oficina.Infrastructure.Identity;

public sealed class JwtOptions
{
    public const string Section = "Jwt";

    [Required] public string Issuer { get; init; } = "oficina-api";
    [Required] public string Audience { get; init; } = "oficina-web";

    /// <summary>HMAC-SHA256 signing key. Must come from an environment variable (Jwt__Key) outside development.</summary>
    [Required, MinLength(32, ErrorMessage = "Jwt:Key deve ter pelo menos 32 caracteres.")]
    public string Key { get; init; } = string.Empty;

    [Range(1, 120)] public int AccessTokenMinutes { get; init; } = 15;
    [Range(1, 90)] public int RefreshTokenDays { get; init; } = 7;

    /// <summary>
    /// A token rotated less than N seconds ago is still accepted (two tabs refreshing at the same time).
    /// Older reuse is treated as theft and revokes the session.
    /// </summary>
    [Range(0, 120)] public int RefreshReuseGraceSeconds { get; init; } = 30;
}
