namespace Oficina.Application.Common.Exceptions;

/// <summary>Credentials or session are invalid (HTTP 401).</summary>
public sealed class AuthenticationFailedException(string message) : Exception(message);
