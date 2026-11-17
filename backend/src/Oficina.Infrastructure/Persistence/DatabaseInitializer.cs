using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Oficina.Application.Auth;
using Oficina.Infrastructure.Identity;

namespace Oficina.Infrastructure.Persistence;

/// <summary>
/// Runs at startup: applies migrations (when Database:ApplyMigrations=true) and seeds idempotently
/// the roles with their default permissions, the first administrator and the reference data.
/// </summary>
public sealed class DatabaseInitializer(
    AppDbContext db,
    RoleManager<ApplicationRole> roleManager,
    UserManager<ApplicationUser> userManager,
    IConfiguration configuration,
    TimeProvider timeProvider,
    ILogger<DatabaseInitializer> logger)
{
    public async Task InitializeAsync(CancellationToken ct = default)
    {
        if (configuration.GetValue<bool>("Database:ApplyMigrations"))
        {
            logger.LogInformation("Aplicando migrations pendentes");
            await db.Database.MigrateAsync(ct);
        }

        await SeedRolesAsync();
        await SeedAdminAsync();
        await ReferenceDataSeeder.SeedAsync(db, ct);
    }

    private async Task SeedRolesAsync()
    {
        foreach (var (roleName, defaults) in Roles.DefaultPermissions)
        {
            var role = await roleManager.FindByNameAsync(roleName);
            var isNew = role is null;
            if (role is null)
            {
                role = new ApplicationRole(roleName);
                await roleManager.CreateAsync(role);
            }

            var existing = (await roleManager.GetClaimsAsync(role))
                .Where(c => c.Type == Permissions.ClaimType).Select(c => c.Value).ToHashSet();

            // New roles get their defaults; Admin always receives permissions added by new versions.
            // Other existing roles keep whatever the administrator configured.
            if (!isNew && roleName != Roles.Admin) continue;

            foreach (var permission in defaults.Where(p => !existing.Contains(p)))
                await roleManager.AddClaimAsync(role, new Claim(Permissions.ClaimType, permission));
        }
    }

    private async Task SeedAdminAsync()
    {
        if (await userManager.Users.AnyAsync()) return;

        var email = configuration["Seed:AdminEmail"];
        var password = configuration["Seed:AdminPassword"];
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
        {
            logger.LogWarning("Nenhum usuário cadastrado e Seed:AdminEmail/Seed:AdminPassword não configurados");
            return;
        }

        var admin = new ApplicationUser
        {
            FullName = "Administrador",
            Email = email,
            UserName = email,
            EmailConfirmed = true,
            CreatedAt = timeProvider.GetUtcNow()
        };
        var result = await userManager.CreateAsync(admin, password);
        if (!result.Succeeded)
            throw new InvalidOperationException(
                "Falha ao criar o administrador inicial: " + string.Join("; ", result.Errors.Select(e => e.Description)));

        await userManager.AddToRoleAsync(admin, Roles.Admin);
        logger.LogInformation("Administrador inicial criado");
    }
}
