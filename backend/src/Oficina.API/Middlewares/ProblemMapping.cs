using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Oficina.Application.Common.Exceptions;
using Oficina.Domain.Common;

namespace Oficina.API.Middlewares;

/// <summary>Result of translating an exception into an HTTP problem response.</summary>
public sealed record ProblemMapping(
    int Status,
    string Title,
    string? Detail,
    string Code,
    IDictionary<string, string[]>? Errors = null)
{
    public bool IsServerError => Status >= 500;

    /// <summary>
    /// Pure mapping from exception to response, kept apart from the handler so it can be unit tested.
    /// Messages are user-facing (pt-BR). Internal details of unexpected errors are never exposed.
    /// </summary>
    public static ProblemMapping From(Exception exception) => exception switch
    {
        ValidationException validation => new(
            StatusCodes.Status400BadRequest,
            "Dados inválidos",
            "Um ou mais campos possuem erros de validação.",
            "validation_error",
            validation.Errors
                .GroupBy(e => ToCamelCase(e.PropertyName))
                .ToDictionary(g => g.Key, g => g.Select(e => e.ErrorMessage).Distinct().ToArray())),

        AuthenticationFailedException authentication => new(
            StatusCodes.Status401Unauthorized, "Não autenticado", authentication.Message, "authentication_failed"),

        UnauthorizedAccessException => new(
            StatusCodes.Status401Unauthorized, "Não autenticado", "Faça login para continuar.", "authentication_required"),

        NotFoundException notFound => new(
            StatusCodes.Status404NotFound, "Recurso não encontrado", notFound.Message, "not_found"),

        DbUpdateConcurrencyException => new(
            StatusCodes.Status409Conflict,
            "Conflito de atualização",
            "O registro foi alterado por outro usuário. Recarregue os dados e tente novamente.",
            "concurrency_conflict"),

        ConflictException conflict => new(
            StatusCodes.Status409Conflict, "Conflito", conflict.Message, "conflict"),

        DomainException domain => new(
            StatusCodes.Status422UnprocessableEntity, "Operação não permitida", domain.Message, domain.Code),

        _ => new(
            StatusCodes.Status500InternalServerError,
            "Erro interno",
            "Ocorreu um erro inesperado. Informe o código de rastreamento ao suporte.",
            "internal_error")
    };

    private static string ToCamelCase(string name) =>
        string.IsNullOrEmpty(name) ? name : char.ToLowerInvariant(name[0]) + name[1..];
}
