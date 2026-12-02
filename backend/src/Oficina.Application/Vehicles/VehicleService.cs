using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Oficina.Application.Common;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;
using Oficina.Domain.Common;
using Oficina.Domain.Vehicles;
using Oficina.Domain.WorkOrders;

namespace Oficina.Application.Vehicles;

public sealed record VehicleInput(
    Guid CustomerId,
    VehicleType Type,
    string Brand,
    string Model,
    int ManufactureYear,
    int ModelYear,
    string Plate,
    string? Color,
    int CurrentMileage,
    string? Vin,
    FuelType Fuel,
    string? Notes);

public sealed record VehicleListItem(
    Guid Id, VehicleType Type, string Brand, string Model, int ModelYear, string Plate, string? Color,
    int CurrentMileage, Guid CustomerId, string CustomerName);

public sealed record VehicleDetails(
    Guid Id, VehicleType Type, string Brand, string Model, int ManufactureYear, int ModelYear, string Plate,
    string? Color, int CurrentMileage, string? Vin, FuelType Fuel, string? Notes,
    Guid CustomerId, string CustomerName, string CustomerPhone, DateTimeOffset CreatedAt);

public sealed record VehicleQuery : PageQuery
{
    public VehicleType? Type { get; init; }
    public Guid? CustomerId { get; init; }
}

public sealed class VehicleInputValidator : AbstractValidator<VehicleInput>
{
    public VehicleInputValidator(TimeProvider clock)
    {
        var maxYear = clock.GetUtcNow().Year + 1;
        RuleFor(x => x.CustomerId).NotEmpty().WithMessage("Selecione o cliente.");
        RuleFor(x => x.Type).IsInEnum();
        RuleFor(x => x.Fuel).IsInEnum();
        RuleFor(x => x.Brand).RequiredText("a marca", 60);
        RuleFor(x => x.Model).RequiredText("o modelo", 80);
        RuleFor(x => x.ManufactureYear).InclusiveBetween(1900, maxYear).WithMessage($"Ano de fabricação deve estar entre 1900 e {maxYear}.");
        RuleFor(x => x.ModelYear)
            .Must((x, year) => year == x.ManufactureYear || year == x.ManufactureYear + 1)
            .WithMessage("O ano do modelo deve ser igual ao ano de fabricação ou o ano seguinte.");
        RuleFor(x => x.Plate).NotEmpty().WithMessage("Informe a placa.")
            .Must(LicensePlate.IsValid).WithMessage("Placa inválida. Use o formato ABC1234 ou ABC1D23.");
        RuleFor(x => x.Color).OptionalText(40);
        RuleFor(x => x.CurrentMileage).GreaterThanOrEqualTo(0).WithMessage("A quilometragem não pode ser negativa.");
        RuleFor(x => x.Vin).Matches("^[A-HJ-NPR-Za-hj-npr-z0-9]{17}$")
            .WithMessage("Chassi inválido. Deve ter 17 caracteres (sem I, O ou Q).")
            .When(x => !string.IsNullOrWhiteSpace(x.Vin));
        RuleFor(x => x.Notes).OptionalText(1000);
    }
}

public sealed class VehicleService(IAppDbContext db)
{
    private static readonly SortColumns<Vehicle> Sorts = new("plate",
        ("plate", v => v.Plate),
        ("model", v => v.Brand + " " + v.Model),
        ("customer", v => v.Customer!.Name),
        ("mileage", v => v.CurrentMileage));

    public Task<PagedResult<VehicleListItem>> ListAsync(VehicleQuery query, CancellationToken ct)
    {
        var vehicles = db.Vehicles.AsNoTracking();
        if (query.Type is { } type) vehicles = vehicles.Where(v => v.Type == type);
        if (query.CustomerId is { } customerId) vehicles = vehicles.Where(v => v.CustomerId == customerId);
        if (query.Like is { } like)
        {
            var plate = LicensePlate.Normalize(query.Search);
            vehicles = vehicles.Where(v =>
                EF.Functions.ILike(v.Brand, like) || EF.Functions.ILike(v.Model, like)
                || EF.Functions.ILike(v.Customer!.Name, like)
                || (plate.Length >= 3 && v.Plate.Contains(plate)));
        }

        return Sorts.Apply(vehicles, query.Sort)
            .Select(v => new VehicleListItem(v.Id, v.Type, v.Brand, v.Model, v.ModelYear, v.Plate, v.Color,
                v.CurrentMileage, v.CustomerId, v.Customer!.Name))
            .ToPagedAsync(query, ct);
    }

    public async Task<VehicleDetails> GetAsync(Guid id, CancellationToken ct) =>
        await db.Vehicles.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => new VehicleDetails(v.Id, v.Type, v.Brand, v.Model, v.ManufactureYear, v.ModelYear, v.Plate,
                v.Color, v.CurrentMileage, v.Vin, v.Fuel, v.Notes, v.CustomerId, v.Customer!.Name, v.Customer.Phone, v.CreatedAt))
            .SingleOrDefaultAsync(ct)
        ?? throw new NotFoundException("Veículo", id);

    public async Task<VehicleDetails> CreateAsync(VehicleInput input, CancellationToken ct)
    {
        await EnsureCustomerExistsAsync(input.CustomerId, ct);
        await EnsureUniqueAsync(input, null, ct);

        var vehicle = new Vehicle(input.CustomerId, input.Type, input.Brand, input.Model, input.ManufactureYear,
            input.ModelYear, input.Plate, input.CurrentMileage, input.Fuel);
        vehicle.Update(input.Type, input.Brand, input.Model, input.ManufactureYear, input.ModelYear, input.Plate,
            input.Color, input.Vin, input.Fuel, input.Notes);

        db.Vehicles.Add(vehicle);
        await db.SaveChangesAsync(ct);
        return await GetAsync(vehicle.Id, ct);
    }

    public async Task<VehicleDetails> UpdateAsync(Guid id, VehicleInput input, CancellationToken ct)
    {
        var vehicle = await db.Vehicles.SingleOrDefaultAsync(v => v.Id == id, ct) ?? throw new NotFoundException("Veículo", id);
        await EnsureUniqueAsync(input, id, ct);

        if (vehicle.CustomerId != input.CustomerId)
        {
            await EnsureCustomerExistsAsync(input.CustomerId, ct);
            vehicle.TransferTo(input.CustomerId);
        }

        vehicle.Update(input.Type, input.Brand, input.Model, input.ManufactureYear, input.ModelYear, input.Plate,
            input.Color, input.Vin, input.Fuel, input.Notes);
        vehicle.SetMileage(input.CurrentMileage);

        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var vehicle = await db.Vehicles.SingleOrDefaultAsync(v => v.Id == id, ct) ?? throw new NotFoundException("Veículo", id);
        if (await db.WorkOrders.AnyAsync(o => o.VehicleId == id
                && o.Status != WorkOrderStatus.Delivered && o.Status != WorkOrderStatus.Canceled, ct))
            throw new DomainException("Este veículo possui ordens de serviço em aberto.", "vehicle_has_open_work_orders");
        db.Vehicles.Remove(vehicle);
        await db.SaveChangesAsync(ct);
    }

    private async Task EnsureCustomerExistsAsync(Guid customerId, CancellationToken ct)
    {
        if (!await db.Customers.AnyAsync(c => c.Id == customerId, ct))
            throw new NotFoundException("Cliente", customerId);
    }

    private async Task EnsureUniqueAsync(VehicleInput input, Guid? exceptId, CancellationToken ct)
    {
        var plate = LicensePlate.Normalize(input.Plate);
        if (await db.Vehicles.AnyAsync(v => v.Plate == plate && v.Id != exceptId, ct))
            throw new ConflictException("Já existe um veículo cadastrado com esta placa.");

        if (!string.IsNullOrWhiteSpace(input.Vin))
        {
            var vin = input.Vin.Trim().ToUpperInvariant();
            if (await db.Vehicles.AnyAsync(v => v.Vin == vin && v.Id != exceptId, ct))
                throw new ConflictException("Já existe um veículo cadastrado com este chassi.");
        }
    }
}
