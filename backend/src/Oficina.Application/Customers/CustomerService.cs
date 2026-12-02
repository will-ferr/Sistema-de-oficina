using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Oficina.Application.Auth;
using Oficina.Application.Common;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;
using Oficina.Domain.Common;
using Oficina.Domain.Customers;
using Oficina.Domain.Vehicles;
using Oficina.Domain.WorkOrders;

namespace Oficina.Application.Customers;

public sealed record AddressDto(
    string Street, string Number, string? Complement, string District, string City, string State, string ZipCode);

public sealed record CustomerInput(
    PersonType Type,
    string Name,
    string? TradeName,
    string Document,
    string Phone,
    string? WhatsApp,
    string? Email,
    AddressDto? Address,
    string? Notes);

public sealed record CustomerListItem(
    Guid Id, PersonType Type, string Name, string? TradeName, string DocumentMasked, string Phone, string? Email,
    int VehicleCount, DateTimeOffset CreatedAt);

public sealed record CustomerVehicleDto(Guid Id, VehicleType Type, string Brand, string Model, int ModelYear, string Plate, int CurrentMileage);

public sealed record CustomerDetails(
    Guid Id, PersonType Type, string Name, string? TradeName, string Document, string Phone, string? WhatsApp,
    string? Email, AddressDto? Address, string? Notes, DateTimeOffset CreatedAt, DateTimeOffset? UpdatedAt,
    IReadOnlyList<CustomerVehicleDto> Vehicles);

public sealed record CustomerQuery : PageQuery
{
    public PersonType? Type { get; init; }
}

public sealed class AddressValidator : AbstractValidator<AddressDto>
{
    public AddressValidator()
    {
        RuleFor(x => x.Street).RequiredText("a rua", 150);
        RuleFor(x => x.Number).RequiredText("o número", 20);
        RuleFor(x => x.Complement).OptionalText(100);
        RuleFor(x => x.District).RequiredText("o bairro", 100);
        RuleFor(x => x.City).RequiredText("a cidade", 100);
        RuleFor(x => x.State).NotEmpty().WithMessage("Informe a UF.")
            .Matches("^[A-Za-z]{2}$").WithMessage("UF inválida.");
        RuleFor(x => x.ZipCode).NotEmpty().WithMessage("Informe o CEP.")
            .Must(z => BrazilianDocument.Digits(z).Length == 8).WithMessage("CEP inválido.");
    }
}

public sealed class CustomerInputValidator : AbstractValidator<CustomerInput>
{
    public CustomerInputValidator()
    {
        RuleFor(x => x.Type).IsInEnum();
        RuleFor(x => x.Name).RequiredText("o nome", 150);
        RuleFor(x => x.TradeName).OptionalText(150);
        RuleFor(x => x.Document).NotEmpty().WithMessage("Informe o CPF/CNPJ.");
        RuleFor(x => x.Document).Must(BrazilianDocument.IsValidCpf).WithMessage("CPF inválido.")
            .When(x => x.Type == PersonType.Individual && !string.IsNullOrWhiteSpace(x.Document));
        RuleFor(x => x.Document).Must(BrazilianDocument.IsValidCnpj).WithMessage("CNPJ inválido.")
            .When(x => x.Type == PersonType.Company && !string.IsNullOrWhiteSpace(x.Document));
        RuleFor(x => x.Phone).Phone();
        RuleFor(x => x.WhatsApp).OptionalPhone();
        RuleFor(x => x.Email).OptionalEmail();
        RuleFor(x => x.Address!).SetValidator(new AddressValidator()).When(x => x.Address is not null);
        RuleFor(x => x.Notes).OptionalText(1000);
    }
}

public sealed class CustomerService(IAppDbContext db, ICurrentUser currentUser)
{
    private static readonly SortColumns<Customer> Sorts = new("name",
        ("name", c => c.Name),
        ("vehicles", c => c.Vehicles.Count(v => !v.IsDeleted)),
        ("createdAt", c => c.CreatedAt));

    public async Task<PagedResult<CustomerListItem>> ListAsync(CustomerQuery query, CancellationToken ct)
    {
        var customers = db.Customers.AsNoTracking();
        if (query.Type is { } type) customers = customers.Where(c => c.Type == type);
        if (query.Like is { } like)
        {
            var digits = query.SearchDigits;
            customers = customers.Where(c =>
                EF.Functions.ILike(c.Name, like)
                || (c.TradeName != null && EF.Functions.ILike(c.TradeName, like))
                || (c.Email != null && EF.Functions.ILike(c.Email, like))
                || (digits.Length >= 3 && (c.Document.Contains(digits) || c.Phone.Contains(digits))));
        }

        var page = await Sorts.Apply(customers, query.Sort)
            .Select(c => new
            {
                c.Id, c.Type, c.Name, c.TradeName, c.Document, c.Phone, c.Email,
                VehicleCount = c.Vehicles.Count(v => !v.IsDeleted), c.CreatedAt
            })
            .ToPagedAsync(query, ct);

        return new PagedResult<CustomerListItem>(
            page.Items.Select(c => new CustomerListItem(c.Id, c.Type, c.Name, c.TradeName,
                BrazilianDocument.Mask(c.Document), c.Phone, c.Email, c.VehicleCount, c.CreatedAt)).ToList(),
            page.Page, page.PageSize, page.TotalCount);
    }

    public async Task<CustomerDetails> GetAsync(Guid id, CancellationToken ct)
    {
        var customer = await db.Customers.AsNoTracking()
                           .Include(c => c.Vehicles.OrderBy(v => v.Plate))
                           .SingleOrDefaultAsync(c => c.Id == id, ct)
                       ?? throw new NotFoundException("Cliente", id);

        // LGPD: the full document is shown only to those who maintain customer data.
        var details = ToDetails(customer);
        return currentUser.HasPermission(Permissions.Customers.Manage)
            ? details
            : details with { Document = BrazilianDocument.Mask(details.Document) };
    }

    public async Task<CustomerDetails> CreateAsync(CustomerInput input, CancellationToken ct)
    {
        await EnsureDocumentIsFreeAsync(input.Document, null, ct);
        var customer = new Customer(input.Type, input.Name, input.Document, input.Phone);
        Apply(customer, input);
        db.Customers.Add(customer);
        await db.SaveChangesAsync(ct);
        return ToDetails(customer);
    }

    public async Task<CustomerDetails> UpdateAsync(Guid id, CustomerInput input, CancellationToken ct)
    {
        var customer = await db.Customers.Include(c => c.Vehicles).SingleOrDefaultAsync(c => c.Id == id, ct)
                       ?? throw new NotFoundException("Cliente", id);
        await EnsureDocumentIsFreeAsync(input.Document, id, ct);
        Apply(customer, input);
        await db.SaveChangesAsync(ct);
        return ToDetails(customer);
    }

    /// <summary>
    /// Soft delete. The customer's vehicles are hidden with them. Blocked while the customer has
    /// work orders in progress, so no open order points to a hidden customer.
    /// </summary>
    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var customer = await db.Customers.Include(c => c.Vehicles).SingleOrDefaultAsync(c => c.Id == id, ct)
                       ?? throw new NotFoundException("Cliente", id);

        if (await db.WorkOrders.AnyAsync(o => o.CustomerId == id
                && o.Status != WorkOrderStatus.Delivered && o.Status != WorkOrderStatus.Canceled, ct))
            throw new DomainException("Este cliente possui ordens de serviço em aberto.", "customer_has_open_work_orders");

        foreach (var vehicle in customer.Vehicles) db.Vehicles.Remove(vehicle);
        db.Customers.Remove(customer);
        await db.SaveChangesAsync(ct);
    }

    private async Task EnsureDocumentIsFreeAsync(string document, Guid? exceptId, CancellationToken ct)
    {
        var digits = BrazilianDocument.Digits(document);
        if (await db.Customers.AnyAsync(c => c.Document == digits && c.Id != exceptId, ct))
            throw new ConflictException("Já existe um cliente cadastrado com este CPF/CNPJ.");
    }

    private static void Apply(Customer customer, CustomerInput input) =>
        customer.Update(input.Type, input.Name, input.TradeName, input.Document, input.Phone, input.WhatsApp, input.Email,
            input.Address is { } a
                ? new Address(a.Street.Trim(), a.Number.Trim(), string.IsNullOrWhiteSpace(a.Complement) ? null : a.Complement.Trim(),
                    a.District.Trim(), a.City.Trim(), a.State.Trim().ToUpperInvariant(), BrazilianDocument.Digits(a.ZipCode))
                : null,
            input.Notes);

    private static CustomerDetails ToDetails(Customer c) => new(
        c.Id, c.Type, c.Name, c.TradeName, c.Document, c.Phone, c.WhatsApp, c.Email,
        c.Address is { } a ? new AddressDto(a.Street, a.Number, a.Complement, a.District, a.City, a.State, a.ZipCode) : null,
        c.Notes, c.CreatedAt, c.UpdatedAt,
        c.Vehicles.Where(v => !v.IsDeleted)
            .Select(v => new CustomerVehicleDto(v.Id, v.Type, v.Brand, v.Model, v.ModelYear, v.Plate, v.CurrentMileage))
            .ToList());
}
