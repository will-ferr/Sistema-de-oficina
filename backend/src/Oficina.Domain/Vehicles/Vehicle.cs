using Oficina.Domain.Common;
using Oficina.Domain.Customers;

namespace Oficina.Domain.Vehicles;

public enum VehicleType
{
    Car,
    Motorcycle
}

public enum FuelType
{
    Gasoline,
    Ethanol,
    Flex,
    Diesel,
    Cng,
    Electric,
    Hybrid
}

public sealed class Vehicle : BaseEntity, ISoftDeletable
{
    private Vehicle() { }

    public Vehicle(Guid customerId, VehicleType type, string brand, string model, int manufactureYear, int modelYear,
        string plate, int currentMileage, FuelType fuel)
    {
        CustomerId = customerId;
        Update(type, brand, model, manufactureYear, modelYear, plate, null, null, fuel, null);
        SetMileage(currentMileage);
    }

    public Guid CustomerId { get; private set; }
    public Customer? Customer { get; private set; }
    public VehicleType Type { get; private set; }
    public string Brand { get; private set; } = string.Empty;
    public string Model { get; private set; } = string.Empty;
    public int ManufactureYear { get; private set; }
    public int ModelYear { get; private set; }
    /// <summary>Uppercase without separators (ABC1234 / ABC1D23).</summary>
    public string Plate { get; private set; } = string.Empty;
    public string? Color { get; private set; }
    public int CurrentMileage { get; private set; }
    /// <summary>Chassis number (VIN), 17 characters when informed.</summary>
    public string? Vin { get; private set; }
    public FuelType Fuel { get; private set; }
    public string? Notes { get; private set; }

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAt { get; set; }
    public Guid? DeletedBy { get; set; }

    public void Update(VehicleType type, string brand, string model, int manufactureYear, int modelYear,
        string plate, string? color, string? vin, FuelType fuel, string? notes)
    {
        if (!LicensePlate.IsValid(plate))
            throw new DomainException("Placa inválida. Use o formato ABC1234 ou ABC1D23.", "invalid_plate");
        if (modelYear < manufactureYear || modelYear > manufactureYear + 1)
            throw new DomainException("O ano do modelo deve ser igual ao ano de fabricação ou o ano seguinte.", "invalid_model_year");

        Type = type;
        Brand = brand.Trim();
        Model = model.Trim();
        ManufactureYear = manufactureYear;
        ModelYear = modelYear;
        Plate = LicensePlate.Normalize(plate);
        Color = string.IsNullOrWhiteSpace(color) ? null : color.Trim();
        Vin = string.IsNullOrWhiteSpace(vin) ? null : vin.Trim().ToUpperInvariant();
        Fuel = fuel;
        Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
    }

    /// <summary>The odometer never goes back; a lower reading is almost always a typo.</summary>
    public void SetMileage(int mileage)
    {
        if (mileage < 0) throw new DomainException("A quilometragem não pode ser negativa.", "invalid_mileage");
        if (mileage < CurrentMileage)
            throw new DomainException(
                $"A quilometragem informada ({mileage:N0} km) é menor que a atual ({CurrentMileage:N0} km).", "mileage_decrease");
        CurrentMileage = mileage;
    }

    /// <summary>Records a reading coming from a work order; ignores readings older than the current one.</summary>
    public void RegisterMileage(int mileage)
    {
        if (mileage > CurrentMileage) CurrentMileage = mileage;
    }

    public void TransferTo(Guid customerId) => CustomerId = customerId;
}
