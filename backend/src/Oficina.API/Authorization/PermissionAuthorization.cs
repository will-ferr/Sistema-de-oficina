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

/// <summary>Builds "perm:*" policies on demand, so no policy has to be registered per permission.</summary>
public sealed class PermissionPolicyProvider(IOptions<AuthorizationOptions> options)
    : DefaultAuthorizationPolicyProvider(options)
{
    public override async Task<AuthorizationPolicy?> GetPolicyAsync(string policyName)
    {
        if (!policyName.StartsWith(HasPermissionAttribute.PolicyPrefix, StringComparison.Ordinal))
            return await base.GetPolicyAsync(policyName);

        var permission = policyName[HasPermissionAttribute.PolicyPrefix.Length..];
        return new AuthorizationPolicyBuilder()
            .RequireAuthenticatedUser()
            .RequireClaim(Permissions.ClaimType, permission)
            .Build();
    }
}
