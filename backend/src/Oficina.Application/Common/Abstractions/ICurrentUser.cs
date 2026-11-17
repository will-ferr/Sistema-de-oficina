namespace Oficina.Application.Common.Abstractions;

/// <summary>The authenticated user of the current request (empty outside of a request).</summary>
public interface ICurrentUser
{
    Guid? UserId { get; }
    string? Name { get; }
    bool HasPermission(string permission);

    /// <summary>Id of the authenticated user; throws when called from an anonymous context.</summary>
    Guid RequiredUserId => UserId ?? throw new UnauthorizedAccessException("Usuário não autenticado.");
}
