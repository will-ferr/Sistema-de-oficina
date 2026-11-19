using Oficina.Domain.Common;
using Oficina.Domain.Vehicles;

namespace Oficina.Domain.Catalog;

public enum CategoryKind
{
    Service,
    Product,
    Revenue,
    Expense
}

/// <summary>Classification for services, products and financial entries (one table, separated by Kind).</summary>
public sealed class Category : BaseEntity
{
    private Category() { }

    public Category(CategoryKind kind, string name)
    {
        Kind = kind;
        Rename(name);
    }

    public CategoryKind Kind { get; private set; }
    public string Name { get; private set; } = string.Empty;

    public void Rename(string name) => Name = name.Trim();
}

public enum ServiceApplicability
{
    Car,
    Motorcycle,
    Both
}

/// <summary>A service the workshop offers (catalog). Named ServiceOffering to avoid clashing with *Service classes.</summary>
public sealed class ServiceOffering : BaseEntity, ISoftDeletable
{
    private ServiceOffering() { }

    public ServiceOffering(string name, Guid categoryId, decimal defaultPrice, int estimatedMinutes, ServiceApplicability applicability)
        => Update(name, null, categoryId, defaultPrice, estimatedMinutes, applicability, true);

    public string Name { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public Guid CategoryId { get; private set; }
    public Category? Category { get; private set; }
    public decimal DefaultPrice { get; private set; }
    public int EstimatedMinutes { get; private set; }
    public ServiceApplicability Applicability { get; private set; }
    public bool IsActive { get; private set; }
    /// <summary>Preventive interval: repeat this service every N km (optional).</summary>
    public int? RecommendedIntervalKm { get; private set; }
    /// <summary>Preventive interval: repeat this service every N months (optional).</summary>
    public int? RecommendedIntervalMonths { get; private set; }

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAt { get; set; }
    public Guid? DeletedBy { get; set; }

    public void Update(string name, string? description, Guid categoryId, decimal defaultPrice, int estimatedMinutes,
        ServiceApplicability applicability, bool isActive, int? recommendedIntervalKm = null, int? recommendedIntervalMonths = null)
    {
        if (recommendedIntervalKm <= 0 || recommendedIntervalMonths <= 0)
            throw new DomainException("O intervalo recomendado deve ser maior que zero.", "invalid_interval");
        if (defaultPrice < 0) throw new DomainException("O valor padrão não pode ser negativo.", "invalid_price");
        if (estimatedMinutes <= 0) throw new DomainException("Informe o tempo estimado.", "invalid_duration");

        Name = name.Trim();
        Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim();
        CategoryId = categoryId;
        DefaultPrice = decimal.Round(defaultPrice, 2);
        EstimatedMinutes = estimatedMinutes;
        Applicability = applicability;
        IsActive = isActive;
        RecommendedIntervalKm = recommendedIntervalKm;
        RecommendedIntervalMonths = recommendedIntervalMonths;
    }

    public bool AppliesTo(VehicleType type) => Applicability switch
    {
        ServiceApplicability.Both => true,
        ServiceApplicability.Car => type == VehicleType.Car,
        _ => type == VehicleType.Motorcycle
    };
}
