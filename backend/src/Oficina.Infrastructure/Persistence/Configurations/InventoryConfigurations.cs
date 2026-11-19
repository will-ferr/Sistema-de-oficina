using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Oficina.Domain.Inventory;
using Oficina.Domain.WorkOrders;

namespace Oficina.Infrastructure.Persistence.Configurations;

internal sealed class ProductConfiguration : IEntityTypeConfiguration<Product>
{
    public void Configure(EntityTypeBuilder<Product> b)
    {
        b.ToTable("products", t =>
        {
            // Last line of defense for "stock never goes negative".
            t.HasCheckConstraint("ck_products_quantity", "quantity_on_hand >= 0");
            t.HasCheckConstraint("ck_products_minimum", "minimum_stock >= 0");
            t.HasCheckConstraint("ck_products_prices", "cost_price >= 0 AND sale_price >= 0");
        });
        b.Property(x => x.Sku).HasMaxLength(40).IsRequired();
        b.Property(x => x.Name).HasMaxLength(150).IsRequired();
        b.Property(x => x.Description).HasMaxLength(1000);
        b.Property(x => x.Brand).HasMaxLength(80);
        b.Property(x => x.Unit).HasMaxLength(5).IsRequired();
        b.Property(x => x.QuantityOnHand).HasPrecision(18, 3);
        b.Property(x => x.MinimumStock).HasPrecision(18, 3);
        b.Property(x => x.Version).IsRowVersion();
        b.Ignore(x => x.IsLowStock);

        b.HasOne(x => x.Category).WithMany().HasForeignKey(x => x.CategoryId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(x => x.Supplier).WithMany().HasForeignKey(x => x.SupplierId).OnDelete(DeleteBehavior.Restrict);

        b.HasIndex(x => x.Sku).IsUnique().HasFilter("is_deleted = false");
        b.HasIndex(x => x.Name);
        b.HasIndex(x => x.CategoryId);
    }
}

internal sealed class PurchaseOrderConfiguration : IEntityTypeConfiguration<PurchaseOrder>
{
    public const string NumberSequence = "purchase_order_numbers";

    public void Configure(EntityTypeBuilder<PurchaseOrder> b)
    {
        b.ToTable("purchase_orders");
        b.Property(x => x.Number).HasDefaultValueSql($"nextval('{NumberSequence}')").ValueGeneratedOnAdd();
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.Notes).HasMaxLength(1000);
        b.Property(x => x.Version).IsRowVersion();
        b.Ignore(x => x.Total);
        b.HasOne(x => x.Supplier).WithMany().HasForeignKey(x => x.SupplierId).OnDelete(DeleteBehavior.Restrict);
        b.HasMany(x => x.Items).WithOne().HasForeignKey(i => i.PurchaseOrderId).OnDelete(DeleteBehavior.Cascade);
        b.HasIndex(x => x.Number).IsUnique();
        b.HasIndex(x => new { x.Status, x.CreatedAt });
    }
}

internal sealed class PurchaseOrderItemConfiguration : IEntityTypeConfiguration<PurchaseOrderItem>
{
    public void Configure(EntityTypeBuilder<PurchaseOrderItem> b)
    {
        b.ToTable("purchase_order_items", t =>
        {
            t.HasCheckConstraint("ck_purchase_order_items_quantity", "quantity > 0 AND unit_cost >= 0");
            t.HasCheckConstraint("ck_purchase_order_items_received", "received_quantity IS NULL OR received_quantity >= 0");
        });
        b.Property(x => x.Id).ValueGeneratedNever();
        b.Property(x => x.Description).HasMaxLength(200).IsRequired();
        b.Property(x => x.Quantity).HasPrecision(18, 3);
        b.Property(x => x.ReceivedQuantity).HasPrecision(18, 3);
        b.Ignore(x => x.Total);
        b.HasOne<Product>().WithMany().HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.Restrict);
        b.HasIndex(x => new { x.PurchaseOrderId, x.ProductId }).IsUnique();
    }
}

internal sealed class StockMovementConfiguration : IEntityTypeConfiguration<StockMovement>
{
    public void Configure(EntityTypeBuilder<StockMovement> b)
    {
        b.ToTable("stock_movements", t =>
        {
            t.HasCheckConstraint("ck_stock_movements_quantity", "quantity <> 0");
            t.HasCheckConstraint("ck_stock_movements_balance", "balance_after >= 0");
        });
        b.Property(x => x.Type).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.Quantity).HasPrecision(18, 3);
        b.Property(x => x.BalanceAfter).HasPrecision(18, 3);
        b.Property(x => x.Reason).HasMaxLength(250).IsRequired();
        b.Property(x => x.UserName).HasMaxLength(150);

        b.HasOne(x => x.Product).WithMany().HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.Restrict);
        // The movement outlives the item: removing an item from an order keeps the stock history.
        b.HasOne<WorkOrderItem>().WithMany().HasForeignKey(x => x.WorkOrderItemId).OnDelete(DeleteBehavior.SetNull);

        b.HasIndex(x => new { x.ProductId, x.CreatedAt });
        b.HasIndex(x => x.CreatedAt);
        // A work order item can be deducted once and returned once: duplicates fail at the database.
        b.HasIndex(x => new { x.WorkOrderItemId, x.Type }).IsUnique().HasFilter("work_order_item_id IS NOT NULL");
    }
}
