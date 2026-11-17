using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Oficina.Application.Auth;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;
using Oficina.Domain.Common;
using Oficina.Infrastructure.Persistence;

namespace Oficina.Infrastructure.Identity;

public sealed class UserAdminService(
    UserManager<ApplicationUser> userManager,
    AppDbContext db,
    ICurrentUser currentUser,
    TimeProvider timeProvider) : IUserAdminService
{
    public async Task<IReadOnlyList<UserDto>> ListAsync(CancellationToken ct)
    {
        var users = await db.Users.AsNoTracking().OrderBy(u => u.FullName).ToListAsync(ct);
        var rolesByUser = await (
                from ur in db.UserRoles
                join r in db.Roles on ur.RoleId equals r.Id
                select new { ur.UserId, r.Name })
            .ToListAsync(ct);

        return users.Select(u => ToDto(u, rolesByUser.Where(x => x.UserId == u.Id).Select(x => x.Name!).ToArray()))
            .ToList();
    }

    public async Task<UserDto> CreateAsync(CreateUserRequest request, CancellationToken ct)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = new ApplicationUser
        {
            FullName = request.Name.Trim(),
            Email = email,
            UserName = email,
            EmailConfirmed = true,
            CreatedAt = timeProvider.GetUtcNow()
        };

        var result = await userManager.CreateAsync(user, request.Password);
        if (!result.Succeeded) throw IdentityErrors.ToException(result);

        await userManager.AddToRolesAsync(user, request.Roles.Distinct());
        return ToDto(user, request.Roles.Distinct().ToArray());
    }

    public async Task<UserDto> UpdateAsync(Guid id, UpdateUserRequest request, CancellationToken ct)
    {
        var user = await userManager.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("Usuário", id);

        if (id == currentUser.UserId)
        {
            if (!request.IsActive)
                throw new DomainException("Você não pode desativar o próprio usuário.", "cannot_deactivate_self");
            if (!request.Roles.Contains(Roles.Admin) && await userManager.IsInRoleAsync(user, Roles.Admin))
                throw new DomainException("Você não pode remover o próprio perfil de administrador.", "cannot_demote_self");
        }

        var email = request.Email.Trim().ToLowerInvariant();
        user.FullName = request.Name.Trim();
        user.Email = email;
        user.UserName = email;
        user.IsActive = request.IsActive;

        var result = await userManager.UpdateAsync(user);
        if (!result.Succeeded) throw IdentityErrors.ToException(result);

        var current = await userManager.GetRolesAsync(user);
        var desired = request.Roles.Distinct().ToArray();
        await userManager.RemoveFromRolesAsync(user, current.Except(desired));
        await userManager.AddToRolesAsync(user, desired.Except(current));

        if (!user.IsActive) await RevokeSessionsAsync(user.Id, ct);

        return ToDto(user, desired);
    }

    public async Task ResetPasswordAsync(Guid id, ResetPasswordRequest request, CancellationToken ct)
    {
        var user = await userManager.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("Usuário", id);
        var token = await userManager.GeneratePasswordResetTokenAsync(user);
        var result = await userManager.ResetPasswordAsync(user, token, request.NewPassword);
        if (!result.Succeeded) throw IdentityErrors.ToException(result);
        await RevokeSessionsAsync(user.Id, ct);
    }

    public async Task<IReadOnlyList<RoleDto>> ListRolesAsync(CancellationToken ct)
    {
        var roles = await db.Roles.AsNoTracking().OrderBy(r => r.Name).ToListAsync(ct);
        var claims = await db.RoleClaims.AsNoTracking()
            .Where(c => c.ClaimType == Permissions.ClaimType).ToListAsync(ct);
        return roles.Select(r => new RoleDto(r.Name!,
                claims.Where(c => c.RoleId == r.Id).Select(c => c.ClaimValue!).OrderBy(p => p).ToArray()))
            .ToList();
    }

    private Task RevokeSessionsAsync(Guid userId, CancellationToken ct)
    {
        var now = timeProvider.GetUtcNow();
        return db.RefreshTokens.Where(t => t.UserId == userId && t.RevokedAt == null)
            .ExecuteUpdateAsync(s => s
                .SetProperty(t => t.RevokedAt, now)
                .SetProperty(t => t.RevocationReason, RevocationReasons.Revoked), ct);
    }

    private static UserDto ToDto(ApplicationUser user, IReadOnlyList<string> roles) =>
        new(user.Id, user.FullName, user.Email ?? string.Empty, user.IsActive, roles, user.LastLoginAt);
}
