using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Oficina.Application.Auth;
using Oficina.Application.Common.Exceptions;
using Oficina.Domain.Common;
using Oficina.Infrastructure.Persistence;

namespace Oficina.Infrastructure.Identity;

public sealed class AuthService(
    UserManager<ApplicationUser> userManager,
    AppDbContext db,
    JwtTokenService tokens,
    IOptions<JwtOptions> jwtOptions,
    TimeProvider timeProvider,
    ILogger<AuthService> logger) : IAuthService
{
    private const string InvalidCredentials = "E-mail ou senha inválidos.";
    private const string SessionExpired = "Sessão expirada. Faça login novamente.";

    public async Task<AuthSession> LoginAsync(LoginRequest request, CancellationToken ct)
    {
        var user = await userManager.FindByEmailAsync(request.Email.Trim());
        if (user is null || !user.IsActive)
        {
            logger.LogWarning("Tentativa de login inválida (usuário inexistente ou inativo)");
            throw new AuthenticationFailedException(InvalidCredentials);
        }

        if (await userManager.IsLockedOutAsync(user))
            throw new AuthenticationFailedException(
                "Conta bloqueada temporariamente por excesso de tentativas. Tente novamente em alguns minutos.");

        if (!await userManager.CheckPasswordAsync(user, request.Password))
        {
            await userManager.AccessFailedAsync(user);
            logger.LogWarning("Senha incorreta para o usuário {UserId}", user.Id);
            throw new AuthenticationFailedException(InvalidCredentials);
        }

        await userManager.ResetAccessFailedCountAsync(user);
        user.LastLoginAt = timeProvider.GetUtcNow();
        await userManager.UpdateAsync(user);

        logger.LogInformation("Usuário {UserId} autenticado", user.Id);
        return await IssueSessionAsync(user, familyId: Guid.CreateVersion7(), ct);
    }

    public async Task<AuthSession> RefreshAsync(string refreshToken, CancellationToken ct)
    {
        var now = timeProvider.GetUtcNow();
        var hash = JwtTokenService.Hash(refreshToken);
        var stored = await db.RefreshTokens.SingleOrDefaultAsync(t => t.TokenHash == hash, ct)
                     ?? throw new AuthenticationFailedException(SessionExpired);

        var grace = TimeSpan.FromSeconds(jwtOptions.Value.RefreshReuseGraceSeconds);
        var concurrentRefresh = stored.RevocationReason == RevocationReasons.Rotated && now - stored.RevokedAt < grace;

        if (stored.RevokedAt is not null && !concurrentRefresh)
        {
            // A rotated token was presented again: it may have been stolen. Kill the whole session family.
            logger.LogWarning("Reuso de refresh token detectado para o usuário {UserId}; sessão revogada", stored.UserId);
            await RevokeFamilyAsync(stored.FamilyId, now, ct);
            throw new AuthenticationFailedException(SessionExpired);
        }

        if (stored.ExpiresAt <= now)
            throw new AuthenticationFailedException(SessionExpired);

        var user = await userManager.FindByIdAsync(stored.UserId.ToString());
        if (user is null || !user.IsActive)
            throw new AuthenticationFailedException(SessionExpired);

        if (stored.RevokedAt is null)
        {
            stored.RevokedAt = now;
            stored.RevocationReason = RevocationReasons.Rotated;
        }
        return await IssueSessionAsync(user, stored.FamilyId, ct);
    }

    public async Task LogoutAsync(string refreshToken, CancellationToken ct)
    {
        var hash = JwtTokenService.Hash(refreshToken);
        var stored = await db.RefreshTokens.SingleOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (stored is not null)
            await RevokeFamilyAsync(stored.FamilyId, timeProvider.GetUtcNow(), ct);
    }

    public async Task<CurrentUserDto> GetCurrentUserAsync(Guid userId, CancellationToken ct)
    {
        var user = await userManager.FindByIdAsync(userId.ToString())
                   ?? throw new NotFoundException("Usuário", userId);
        var (roles, permissions) = await GetAccessAsync(user, ct);
        return ToDto(user, roles, permissions);
    }

    public async Task ChangePasswordAsync(Guid userId, ChangePasswordRequest request, CancellationToken ct)
    {
        var user = await userManager.FindByIdAsync(userId.ToString())
                   ?? throw new NotFoundException("Usuário", userId);

        var result = await userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
        {
            if (result.Errors.Any(e => e.Code == nameof(IdentityErrorDescriber.PasswordMismatch)))
                throw new DomainException("A senha atual está incorreta.", "invalid_current_password");
            throw IdentityErrors.ToException(result);
        }
    }

    private async Task<AuthSession> IssueSessionAsync(ApplicationUser user, Guid familyId, CancellationToken ct)
    {
        var now = timeProvider.GetUtcNow();
        var (roles, permissions) = await GetAccessAsync(user, ct);
        var (accessToken, expiresAt) = tokens.CreateAccessToken(user, roles, permissions);

        var refreshToken = JwtTokenService.NewRefreshToken();
        var refreshExpiresAt = now.AddDays(jwtOptions.Value.RefreshTokenDays);
        db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            FamilyId = familyId,
            TokenHash = JwtTokenService.Hash(refreshToken),
            CreatedAt = now,
            ExpiresAt = refreshExpiresAt
        });
        await db.SaveChangesAsync(ct);

        return new AuthSession(
            new AuthResponse(accessToken, expiresAt, ToDto(user, roles, permissions)),
            refreshToken,
            refreshExpiresAt);
    }

    private async Task<(IReadOnlyList<string> Roles, IReadOnlyList<string> Permissions)> GetAccessAsync(
        ApplicationUser user, CancellationToken ct)
    {
        var roles = (await userManager.GetRolesAsync(user)).ToArray();
        var permissions = await (
                from claim in db.RoleClaims
                join role in db.Roles on claim.RoleId equals role.Id
                where roles.Contains(role.Name!) && claim.ClaimType == Permissions.ClaimType
                select claim.ClaimValue!)
            .Distinct()
            .OrderBy(p => p)
            .ToArrayAsync(ct);
        return (roles, permissions);
    }

    private async Task RevokeFamilyAsync(Guid familyId, DateTimeOffset now, CancellationToken ct) =>
        await db.RefreshTokens
            .Where(t => t.FamilyId == familyId && t.RevokedAt == null)
            .ExecuteUpdateAsync(s => s
                .SetProperty(t => t.RevokedAt, now)
                .SetProperty(t => t.RevocationReason, RevocationReasons.Revoked), ct);

    private static CurrentUserDto ToDto(ApplicationUser user, IReadOnlyList<string> roles, IReadOnlyList<string> permissions) =>
        new(user.Id, user.FullName, user.Email ?? string.Empty, roles, permissions);
}

internal static class IdentityErrors
{
    public static Exception ToException(IdentityResult result)
    {
        if (result.Errors.Any(e => e.Code is "DuplicateEmail" or "DuplicateUserName"))
            return new ConflictException("Já existe um usuário com este e-mail.");
        return new DomainException(string.Join(" ", result.Errors.Select(e => e.Description)), "identity_error");
    }
}
