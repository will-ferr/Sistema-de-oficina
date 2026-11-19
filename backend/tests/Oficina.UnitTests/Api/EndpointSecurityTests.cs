using System.Reflection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using Oficina.API.Authorization;
using Oficina.API.Controllers;
using Oficina.Application.Auth;
using Shouldly;

namespace Oficina.UnitTests.Api;

/// <summary>Fails the build when someone adds an endpoint and forgets to declare who may call it.</summary>
public class EndpointSecurityTests
{
    /// <summary>Endpoints deliberately open to any logged-in user (or to anyone, in the case of login).</summary>
    private static readonly HashSet<string> Exceptions =
    [
        $"{nameof(AuthController)}.{nameof(AuthController.Login)}",
        $"{nameof(AuthController)}.{nameof(AuthController.Refresh)}",
        $"{nameof(AuthController)}.{nameof(AuthController.Logout)}",
        $"{nameof(AuthController)}.{nameof(AuthController.Me)}",
        $"{nameof(AuthController)}.{nameof(AuthController.ChangePassword)}",
        $"{nameof(CategoriesController)}.{nameof(CategoriesController.List)}",
        $"{nameof(WorkshopController)}.{nameof(WorkshopController.Get)}",
        // Customer quote link: protected by the secret token in the URL and by rate limiting.
        $"{nameof(PublicQuotesController)}.{nameof(PublicQuotesController.Get)}",
        $"{nameof(PublicQuotesController)}.{nameof(PublicQuotesController.Pdf)}",
        $"{nameof(PublicQuotesController)}.{nameof(PublicQuotesController.Approve)}",
        $"{nameof(PublicQuotesController)}.{nameof(PublicQuotesController.Reject)}"
    ];

    private static IEnumerable<MethodInfo> Actions => typeof(AuthController).Assembly.GetTypes()
        .Where(t => typeof(ControllerBase).IsAssignableFrom(t) && !t.IsAbstract)
        .SelectMany(t => t.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly))
        .Where(m => m.GetCustomAttributes<HttpMethodAttribute>().Any());

    private static bool DeclaresPermission(MemberInfo member) =>
        member.GetCustomAttributes<HasPermissionAttribute>().Any() || member.GetCustomAttributes<HasAnyPermissionAttribute>().Any();

    [Fact]
    public void Every_endpoint_declares_a_permission()
    {
        var unprotected = Actions
            .Where(a => !DeclaresPermission(a) && !DeclaresPermission(a.DeclaringType!))
            .Select(a => $"{a.DeclaringType!.Name}.{a.Name}")
            .Where(name => !Exceptions.Contains(name))
            .ToList();

        unprotected.ShouldBeEmpty();
    }

    [Fact]
    public void Administrator_has_every_permission_and_only_administrators_manage_users()
    {
        Roles.DefaultPermissions[Roles.Admin].ShouldBe(Permissions.All, ignoreOrder: true);
        foreach (var role in Roles.DefaultPermissions.Where(r => r.Key != Roles.Admin))
            role.Value.ShouldNotContain(Permissions.Users.Manage);
    }

    [Fact]
    public void Mechanics_have_no_access_to_finance_or_reports()
    {
        var mechanic = Roles.DefaultPermissions[Roles.Mechanic];

        mechanic.ShouldNotContain(Permissions.Finance.View);
        mechanic.ShouldNotContain(Permissions.Reports.View);
    }
}
