using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;
using Oficina.Application.Auth;

namespace Oficina.API.Authorization;

/// <summary>
/// [HasPermission(Permissions.Customers.Manage)] — the endpoint requires that permission claim.
/// Several attributes on the same endpoint are combined with AND.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = true)]
public sealed class HasPermissionAttribute(string permission) : AuthorizeAttribute(PolicyPrefix + permission)
{
    public const string PolicyPrefix = "perm:";
}

/// <summary>[HasAnyPermission(a, b)] — the endpoint requires at least one of the permissions.</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class HasAnyPermissionAttribute(params string[] permissions)
    : AuthorizeAttribute(HasPermissionAttribute.PolicyPrefix + string.Join(Separator, permissions))
{
    public const char Separator = '|';
}

/// <summary>Builds "perm:*" policies on demand, so no policy has to be registered per permission.</summary>
public sealed class PermissionPolicyProvider(IOptions<AuthorizationOptions> options)
    : DefaultAuthorizationPolicyProvider(options)
{
    public override async Task<AuthorizationPolicy?> GetPolicyAsync(string policyName)
    {
        if (!policyName.StartsWith(HasPermissionAttribute.PolicyPrefix, StringComparison.Ordinal))
            return await base.GetPolicyAsync(policyName);

        var permissions = policyName[HasPermissionAttribute.PolicyPrefix.Length..].Split(HasAnyPermissionAttribute.Separator);
        return new AuthorizationPolicyBuilder()
            .RequireAuthenticatedUser()
            .RequireClaim(Permissions.ClaimType, permissions)
            .Build();
    }
}
