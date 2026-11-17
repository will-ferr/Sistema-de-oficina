using FluentValidation;
using Oficina.Domain.Common;

namespace Oficina.Application.Common;

/// <summary>Reusable FluentValidation rules with pt-BR messages.</summary>
public static class ValidationRules
{
    public static IRuleBuilderOptions<T, string> RequiredText<T>(this IRuleBuilder<T, string> rule, string field, int max = 150) =>
        rule.NotEmpty().WithMessage($"Informe {field}.")
            .MaximumLength(max).WithMessage($"Máximo de {max} caracteres.");

    public static IRuleBuilderOptions<T, string?> OptionalText<T>(this IRuleBuilder<T, string?> rule, int max = 500) =>
        rule.MaximumLength(max).WithMessage($"Máximo de {max} caracteres.");

    public static IRuleBuilderOptions<T, string> Phone<T>(this IRuleBuilder<T, string> rule) =>
        rule.NotEmpty().WithMessage("Informe o telefone.")
            .Must(p => BrazilianDocument.Digits(p).Length is 10 or 11).WithMessage("Telefone inválido. Informe DDD + número.");

    public static IRuleBuilderOptions<T, string?> OptionalPhone<T>(this IRuleBuilder<T, string?> rule) =>
        rule.Must(p => string.IsNullOrWhiteSpace(p) || BrazilianDocument.Digits(p).Length is 10 or 11)
            .WithMessage("Telefone inválido. Informe DDD + número.");

    public static IRuleBuilderOptions<T, string?> OptionalEmail<T>(this IRuleBuilder<T, string?> rule) =>
        rule.Must(e => string.IsNullOrWhiteSpace(e) || System.Net.Mail.MailAddress.TryCreate(e.Trim(), out _))
            .WithMessage("E-mail inválido.")
            .MaximumLength(150).WithMessage("Máximo de 150 caracteres.");

    public static IRuleBuilderOptions<T, string> Cpf<T>(this IRuleBuilder<T, string> rule) =>
        rule.NotEmpty().WithMessage("Informe o CPF.").Must(BrazilianDocument.IsValidCpf).WithMessage("CPF inválido.");

    public static IRuleBuilderOptions<T, decimal> Money<T>(this IRuleBuilder<T, decimal> rule, string field) =>
        rule.GreaterThanOrEqualTo(0).WithMessage($"{field} não pode ser negativo.")
            .PrecisionScale(18, 2, true).WithMessage($"{field} deve ter no máximo 2 casas decimais.");
}
