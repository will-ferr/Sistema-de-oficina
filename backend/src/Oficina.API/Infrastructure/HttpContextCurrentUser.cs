using System.Security.Claims;
using Oficina.Application.Auth;
using Oficina.Application.Common.Abstractions;

namespace Oficina.API.Infrastructure;

public sealed class HttpContextCurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    private ClaimsPrincipal? User => accessor.HttpContext?.User;

    public Guid? UserId
    {
        get
        {
            var value = User?.FindFirstValue("sub") ?? User?.FindFirstValue(ClaimTypes.NameIdentifier);
            return Guid.TryParse(value, out var id) ? id : null;
        }
    }

    public string? Name => User?.FindFirstValue("name");

    public bool HasPermission(string permission) =>
        User?.HasClaim(Permissions.ClaimType, permission) ?? false;
}
