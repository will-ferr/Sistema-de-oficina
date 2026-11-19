using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Oficina.Application.Auth;
using Oficina.Application.Common;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;
using Oficina.Domain.Common;
using Oficina.Domain.People;

namespace Oficina.Application.People;

// ---------------- Employees ----------------

public sealed record EmployeeInput(
    string Name, string Cpf, string Phone, string? Email, string Position, string? Specialty,
    DateOnly HireDate, EmployeeStatus Status, decimal CommissionPercent = 0);

public sealed record EmployeeDto(
    Guid Id, string Name, string Cpf, string Phone, string? Email, string Position, string? Specialty,
    DateOnly HireDate, EmployeeStatus Status, decimal CommissionPercent = 0);

public sealed record EmployeeQuery : PageQuery
{
    public EmployeeStatus? Status { get; init; }
}

public sealed class EmployeeInputValidator : AbstractValidator<EmployeeInput>
{
    public EmployeeInputValidator(TimeProvider clock)
    {
        RuleFor(x => x.Name).RequiredText("o nome", 150);
        RuleFor(x => x.Cpf).Cpf();
        RuleFor(x => x.Phone).Phone();
        RuleFor(x => x.Email).OptionalEmail();
        RuleFor(x => x.Position).RequiredText("o cargo", 80);
        RuleFor(x => x.Specialty).OptionalText(120);
        RuleFor(x => x.HireDate)
            .LessThanOrEqualTo(_ => DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime.AddDays(60)))
            .WithMessage("Data de contratação inválida.");
        RuleFor(x => x.Status).IsInEnum();
        RuleFor(x => x.CommissionPercent).InclusiveBetween(0, 100).WithMessage("A comissão deve estar entre 0% e 100%.");
    }
}

public sealed class EmployeeService(IAppDbContext db, ICurrentUser currentUser)
{
    public async Task<PagedResult<EmployeeDto>> ListAsync(EmployeeQuery query, CancellationToken ct)
    {
        var employees = db.Employees.AsNoTracking();
        if (query.Status is { } status) employees = employees.Where(e => e.Status == status);
        if (query.Like is { } like)
            employees = employees.Where(e => EF.Functions.ILike(e.Name, like) || EF.Functions.ILike(e.Position, like)
                                             || (e.Specialty != null && EF.Functions.ILike(e.Specialty, like)));
        var page = await employees.OrderBy(e => e.Name)
            .Select(e => new EmployeeDto(e.Id, e.Name, e.Cpf, e.Phone, e.Email, e.Position, e.Specialty, e.HireDate, e.Status, e.CommissionPercent))
            .ToPagedAsync(query, ct);
        return page with { Items = page.Items.Select(Protect).ToList() };
    }

    public async Task<EmployeeDto> GetAsync(Guid id, CancellationToken ct) =>
        Protect(ToDto(await db.Employees.AsNoTracking().SingleOrDefaultAsync(e => e.Id == id, ct)
                      ?? throw new NotFoundException("Funcionário", id)));

    /// <summary>LGPD: the full CPF is shown only to those who maintain employee data.</summary>
    private EmployeeDto Protect(EmployeeDto employee) => currentUser.HasPermission(Permissions.Employees.Manage)
        ? employee
        : employee with { Cpf = BrazilianDocument.Mask(employee.Cpf) };

    public async Task<EmployeeDto> CreateAsync(EmployeeInput input, CancellationToken ct)
    {
        await EnsureCpfIsFreeAsync(input.Cpf, null, ct);
        var employee = new Employee(input.Name, input.Cpf, input.Phone, input.Position, input.HireDate);
        Apply(employee, input);
        db.Employees.Add(employee);
        await db.SaveChangesAsync(ct);
        return ToDto(employee);
    }

    public async Task<EmployeeDto> UpdateAsync(Guid id, EmployeeInput input, CancellationToken ct)
    {
        var employee = await db.Employees.SingleOrDefaultAsync(e => e.Id == id, ct) ?? throw new NotFoundException("Funcionário", id);
        await EnsureCpfIsFreeAsync(input.Cpf, id, ct);
        Apply(employee, input);
        await db.SaveChangesAsync(ct);
        return ToDto(employee);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var employee = await db.Employees.SingleOrDefaultAsync(e => e.Id == id, ct) ?? throw new NotFoundException("Funcionário", id);
        db.Employees.Remove(employee);
        await db.SaveChangesAsync(ct);
    }

    private async Task EnsureCpfIsFreeAsync(string cpf, Guid? exceptId, CancellationToken ct)
    {
        var digits = BrazilianDocument.Digits(cpf);
        if (await db.Employees.AnyAsync(e => e.Cpf == digits && e.Id != exceptId, ct))
            throw new ConflictException("Já existe um funcionário cadastrado com este CPF.");
    }

    private static void Apply(Employee e, EmployeeInput i) =>
        e.Update(i.Name, i.Cpf, i.Phone, i.Email, i.Position, i.Specialty, i.HireDate, i.Status, i.CommissionPercent);

    private static EmployeeDto ToDto(Employee e) =>
        new(e.Id, e.Name, e.Cpf, e.Phone, e.Email, e.Position, e.Specialty, e.HireDate, e.Status, e.CommissionPercent);
}

// ---------------- Suppliers ----------------

public sealed record SupplierInput(string Name, string? Document, string? ContactName, string? Phone, string? Email, string? Notes);

public sealed record SupplierDto(Guid Id, string Name, string? Document, string? ContactName, string? Phone, string? Email, string? Notes);

public sealed class SupplierInputValidator : AbstractValidator<SupplierInput>
{
    public SupplierInputValidator()
    {
        RuleFor(x => x.Name).RequiredText("o nome", 150);
        RuleFor(x => x.Document).Must(d => string.IsNullOrWhiteSpace(d) || BrazilianDocument.IsValid(d))
            .WithMessage("CNPJ/CPF inválido.");
        RuleFor(x => x.ContactName).OptionalText(150);
        RuleFor(x => x.Phone).OptionalPhone();
        RuleFor(x => x.Email).OptionalEmail();
        RuleFor(x => x.Notes).OptionalText(1000);
    }
}

public sealed class SupplierService(IAppDbContext db)
{
    public Task<PagedResult<SupplierDto>> ListAsync(PageQuery query, CancellationToken ct)
    {
        var suppliers = db.Suppliers.AsNoTracking();
        if (query.Like is { } like)
        {
            var digits = query.SearchDigits;
            suppliers = suppliers.Where(s => EF.Functions.ILike(s.Name, like)
                                             || (s.ContactName != null && EF.Functions.ILike(s.ContactName, like))
                                             || (digits.Length >= 3 && s.Document != null && s.Document.Contains(digits)));
        }
        return suppliers.OrderBy(s => s.Name)
            .Select(s => new SupplierDto(s.Id, s.Name, s.Document, s.ContactName, s.Phone, s.Email, s.Notes))
            .ToPagedAsync(query, ct);
    }

    public async Task<SupplierDto> GetAsync(Guid id, CancellationToken ct) =>
        ToDto(await db.Suppliers.AsNoTracking().SingleOrDefaultAsync(s => s.Id == id, ct)
              ?? throw new NotFoundException("Fornecedor", id));

    public async Task<SupplierDto> CreateAsync(SupplierInput input, CancellationToken ct)
    {
        await EnsureDocumentIsFreeAsync(input.Document, null, ct);
        var supplier = new Supplier(input.Name);
        supplier.Update(input.Name, input.Document, input.ContactName, input.Phone, input.Email, input.Notes);
        db.Suppliers.Add(supplier);
        await db.SaveChangesAsync(ct);
        return ToDto(supplier);
    }

    public async Task<SupplierDto> UpdateAsync(Guid id, SupplierInput input, CancellationToken ct)
    {
        var supplier = await db.Suppliers.SingleOrDefaultAsync(s => s.Id == id, ct) ?? throw new NotFoundException("Fornecedor", id);
        await EnsureDocumentIsFreeAsync(input.Document, id, ct);
        supplier.Update(input.Name, input.Document, input.ContactName, input.Phone, input.Email, input.Notes);
        await db.SaveChangesAsync(ct);
        return ToDto(supplier);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var supplier = await db.Suppliers.SingleOrDefaultAsync(s => s.Id == id, ct) ?? throw new NotFoundException("Fornecedor", id);
        db.Suppliers.Remove(supplier);
        await db.SaveChangesAsync(ct);
    }

    private async Task EnsureDocumentIsFreeAsync(string? document, Guid? exceptId, CancellationToken ct)
    {
        var digits = BrazilianDocument.Digits(document);
        if (digits.Length > 0 && await db.Suppliers.AnyAsync(s => s.Document == digits && s.Id != exceptId, ct))
            throw new ConflictException("Já existe um fornecedor cadastrado com este CNPJ/CPF.");
    }

    private static SupplierDto ToDto(Supplier s) => new(s.Id, s.Name, s.Document, s.ContactName, s.Phone, s.Email, s.Notes);
}
