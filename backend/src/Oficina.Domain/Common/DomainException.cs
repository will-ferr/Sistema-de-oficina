namespace Oficina.Domain.Common;

/// <summary>
/// A business rule was violated (e.g. "Estoque insuficiente"). The message is user-facing,
/// in Brazilian Portuguese, and is returned to the client as HTTP 422.
/// </summary>
public class DomainException(string message, string code = "domain_rule_violation") : Exception(message)
{
    public string Code { get; } = code;
}
