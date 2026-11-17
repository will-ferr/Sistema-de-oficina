namespace Oficina.Application.Common.Exceptions;

/// <summary>State conflict such as a duplicated document or a concurrent update.</summary>
public sealed class ConflictException(string message) : Exception(message);
