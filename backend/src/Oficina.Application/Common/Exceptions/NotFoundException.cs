namespace Oficina.Application.Common.Exceptions;

public sealed class NotFoundException(string resource, object key)
    : Exception($"{resource} não encontrado(a).")
{
    public string Resource { get; } = resource;
    public object Key { get; } = key;
}
