using Oficina.Domain.Catalog;
using Oficina.Domain.Common;
using Oficina.Domain.People;

namespace Oficina.Domain.Inventory;

/// <summary>
/// A part or product kept in stock. <see cref="QuantityOnHand"/> is never changed through this entity:
/// every change goes through the stock service, which updates it atomically and writes a
/// <see cref="StockMovement"/> in the same transaction.
/// </summary>
public sealed class Product : BaseEntity, ISoftDeletable
{
    public static readonly string[] Units = ["UN", "L", "KG", "M", "PAR", "JG", "CX"];

    private Product() { }

    public Product(string sku, string name, Guid categoryId, string unit, decimal costPrice, decimal salePrice, decimal minimumStock) =>
        Update(sku, name, null, categoryId, null, null, unit, costPrice, salePrice, minimumStock, true);

    public string Sku { get; private set; } = string.Empty;
    public string Name { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public Guid CategoryId { get; private set; }
    public Category? Category { get; private set; }
    public string? Brand { get; private set; }
    public Guid? SupplierId { get; private set; }
    public Supplier? Supplier { get; private set; }
    /// <summary>Unit of measure (UN, L, KG...). Quantities allow 3 decimals (e.g. 4.5 L of oil).</summary>
    public string Unit { get; private set; } = "UN";
    public decimal QuantityOnHand { get; private set; }
    public decimal MinimumStock { get; private set; }
    /// <summary>Weighted average cost, recalculated on every entry.</summary>
    public decimal CostPrice { get; private set; }
    public decimal SalePrice { get; private set; }
    public bool IsActive { get; private set; }

    /// <summary>PostgreSQL xmin: optimistic concurrency for edits of the product data.</summary>
    public uint Version { get; private set; }

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAt { get; set; }
    public Guid? DeletedBy { get; set; }

    public bool IsLowStock => QuantityOnHand <= MinimumStock;

    public void Update(string sku, string name, string? description, Guid categoryId, string? brand, Guid? supplierId,
        string unit, decimal costPrice, decimal salePrice, decimal minimumStock, bool isActive)
    {
        if (costPrice < 0 || salePrice < 0) throw new DomainException("Preços não podem ser negativos.", "invalid_price");
        if (minimumStock < 0) throw new DomainException("O estoque mínimo não pode ser negativo.", "invalid_minimum_stock");
        if (!Units.Contains(unit)) throw new DomainException("Unidade de medida inválida.", "invalid_unit");

        Sku = sku.Trim().ToUpperInvariant();
        Name = name.Trim();
        Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim();
        CategoryId = categoryId;
        Brand = string.IsNullOrWhiteSpace(brand) ? null : brand.Trim();
        SupplierId = supplierId;
        Unit = unit;
        CostPrice = decimal.Round(costPrice, 2);
        SalePrice = decimal.Round(salePrice, 2);
        MinimumStock = minimumStock;
        IsActive = isActive;
    }
}

public enum StockMovementType
{
    /// <summary>Purchase / receiving.</summary>
    Entry,
    /// <summary>Manual exit (loss, internal use, sale without work order).</summary>
    Exit,
    /// <summary>Inventory count correction (positive or negative).</summary>
    Adjustment,
    /// <summary>Part applied in a work order.</summary>
    WorkOrderExit,
    /// <summary>Part returned to stock (item removed or work order canceled after the part was applied).</summary>
    WorkOrderReturn
}

/// <summary>
/// Immutable record of one stock change. <see cref="Quantity"/> is signed: positive adds to the stock,
/// negative removes from it. <see cref="BalanceAfter"/> makes every row auditable on its own.
/// </summary>
public sealed class StockMovement : BaseEntity
{
    private StockMovement() { }

    public StockMovement(Guid productId, StockMovementType type, decimal quantity, decimal balanceAfter, decimal unitCost,
        string reason, Guid? workOrderItemId, Guid? supplierId, Guid? userId, string? userName)
    {
        if (quantity == 0) throw new DomainException("A quantidade deve ser diferente de zero.", "invalid_quantity");
        ProductId = productId;
        Type = type;
        Quantity = quantity;
        BalanceAfter = balanceAfter;
        UnitCost = unitCost;
        Reason = reason.Trim();
        WorkOrderItemId = workOrderItemId;
        SupplierId = supplierId;
        UserId = userId;
        UserName = userName;
    }

    public Guid ProductId { get; private set; }
    public Product? Product { get; private set; }
    public StockMovementType Type { get; private set; }
    public decimal Quantity { get; private set; }
    public decimal BalanceAfter { get; private set; }
    public decimal UnitCost { get; private set; }
    public string Reason { get; private set; } = string.Empty;
    public Guid? WorkOrderItemId { get; private set; }
    public Guid? SupplierId { get; private set; }
    public Guid? UserId { get; private set; }
    /// <summary>Snapshot of who did it, readable even if the account is renamed or removed.</summary>
    public string? UserName { get; private set; }
}
