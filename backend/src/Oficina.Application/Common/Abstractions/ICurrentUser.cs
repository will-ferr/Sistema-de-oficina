namespace Oficina.Application.Common.Abstractions;

/// <summary>The authenticated user of the current request (null outside of a request).</summary>
public interface ICurrentUser
{
    Guid? UserId { get; }
}
