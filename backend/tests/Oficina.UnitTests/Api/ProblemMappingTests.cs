using FluentValidation;
using FluentValidation.Results;
using Microsoft.EntityFrameworkCore;
using Oficina.API.Middlewares;
using Oficina.Application.Common.Exceptions;
using Oficina.Domain.Common;
using Shouldly;

namespace Oficina.UnitTests.Api;

public class ProblemMappingTests
{
    [Fact]
    public void Validation_errors_map_to_400_with_fields_in_camel_case()
    {
        var exception = new ValidationException(
        [
            new ValidationFailure("Document", "CPF inválido."),
            new ValidationFailure("Document", "CPF inválido."),
            new ValidationFailure("Name", "Nome é obrigatório.")
        ]);

        var mapping = ProblemMapping.From(exception);

        mapping.Status.ShouldBe(400);
        mapping.Code.ShouldBe("validation_error");
        mapping.Errors.ShouldNotBeNull();
        mapping.Errors["document"].ShouldBe(["CPF inválido."]);
        mapping.Errors["name"].ShouldBe(["Nome é obrigatório."]);
    }

    [Fact]
    public void Not_found_maps_to_404() =>
        ProblemMapping.From(new NotFoundException("Cliente", Guid.NewGuid())).Status.ShouldBe(404);

    [Fact]
    public void Concurrency_conflict_maps_to_409_with_friendly_message()
    {
        var mapping = ProblemMapping.From(new DbUpdateConcurrencyException());

        mapping.Status.ShouldBe(409);
        mapping.Code.ShouldBe("concurrency_conflict");
        mapping.Detail.ShouldNotBeNull().ShouldContain("alterado por outro usuário");
    }

    [Fact]
    public void Domain_rule_violation_maps_to_422_and_keeps_its_code_and_message()
    {
        var mapping = ProblemMapping.From(new DomainException("Estoque insuficiente.", "insufficient_stock"));

        mapping.Status.ShouldBe(422);
        mapping.Code.ShouldBe("insufficient_stock");
        mapping.Detail.ShouldBe("Estoque insuficiente.");
    }

    [Fact]
    public void Unexpected_errors_map_to_500_without_leaking_internal_details()
    {
        var mapping = ProblemMapping.From(new InvalidOperationException("Npgsql connection string Password=secret"));

        mapping.Status.ShouldBe(500);
        mapping.IsServerError.ShouldBeTrue();
        mapping.Detail.ShouldNotBeNull().ShouldNotContain("secret");
    }
}
