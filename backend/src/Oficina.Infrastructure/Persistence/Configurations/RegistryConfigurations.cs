using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Oficina.Domain.Catalog;
using Oficina.Domain.Customers;
using Oficina.Domain.People;
using Oficina.Domain.Vehicles;

namespace Oficina.Infrastructure.Persistence.Configurations;

// Enums are stored as text: readable in SQL and in reports, and safe when new values are added.
// Unique indexes on soft-deletable tables are partial (WHERE NOT is_deleted), so a removed record
// does not block registering the same document/plate again.

internal sealed class CustomerConfiguration : IEntityTypeConfiguration<Customer>
{
    public void Configure(EntityTypeBuilder<Customer> b)
    {
        b.ToTable("customers");
        b.Property(x => x.Type).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.Name).HasMaxLength(150).IsRequired();
        b.Property(x => x.TradeName).HasMaxLength(150);
        b.Property(x => x.Document).HasMaxLength(14).IsRequired();
        b.Property(x => x.Phone).HasMaxLength(11).IsRequired();
        b.Property(x => x.WhatsApp).HasMaxLength(11);
        b.Property(x => x.Email).HasMaxLength(150);
        b.Property(x => x.Notes).HasMaxLength(1000);

        b.OwnsOne(x => x.Address, a =>
        {
            a.Property(p => p.Street).HasColumnName("address_street").HasMaxLength(150);
            a.Property(p => p.Number).HasColumnName("address_number").HasMaxLength(20);
            a.Property(p => p.Complement).HasColumnName("address_complement").HasMaxLength(100);
            a.Property(p => p.District).HasColumnName("address_district").HasMaxLength(100);
            a.Property(p => p.City).HasColumnName("address_city").HasMaxLength(100);
            a.Property(p => p.State).HasColumnName("address_state").HasMaxLength(2);
            a.Property(p => p.ZipCode).HasColumnName("address_zip_code").HasMaxLength(8);
        });

        b.HasIndex(x => x.Document).IsUnique().HasFilter("is_deleted = false");
        b.HasIndex(x => x.Name);
        b.HasMany(x => x.Vehicles).WithOne(v => v.Customer).HasForeignKey(v => v.CustomerId).OnDelete(DeleteBehavior.Restrict);
        b.Navigation(x => x.Vehicles).UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}

internal sealed class VehicleConfiguration : IEntityTypeConfiguration<Vehicle>
{
    public void Configure(EntityTypeBuilder<Vehicle> b)
    {
        b.ToTable("vehicles", t =>
        {
            t.HasCheckConstraint("ck_vehicles_mileage", "current_mileage >= 0");
            t.HasCheckConstraint("ck_vehicles_model_year", "model_year BETWEEN manufacture_year AND manufacture_year + 1");
        });
        b.Property(x => x.Type).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.Fuel).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.Brand).HasMaxLength(60).IsRequired();
        b.Property(x => x.Model).HasMaxLength(80).IsRequired();
        b.Property(x => x.Plate).HasMaxLength(7).IsRequired();
        b.Property(x => x.Color).HasMaxLength(40);
        b.Property(x => x.Vin).HasMaxLength(17);
        b.Property(x => x.Notes).HasMaxLength(1000);

        b.HasIndex(x => x.Plate).IsUnique().HasFilter("is_deleted = false");
        b.HasIndex(x => x.Vin).IsUnique().HasFilter("is_deleted = false AND vin IS NOT NULL");
        b.HasIndex(x => x.CustomerId);
    }
}

internal sealed class EmployeeConfiguration : IEntityTypeConfiguration<Employee>
{
    public void Configure(EntityTypeBuilder<Employee> b)
    {
        b.ToTable("employees", t => t.HasCheckConstraint("ck_employees_commission", "commission_percent BETWEEN 0 AND 100"));
        b.Property(x => x.CommissionPercent).HasPrecision(5, 2);
        b.Property(x => x.Name).HasMaxLength(150).IsRequired();
        b.Property(x => x.Cpf).HasMaxLength(11).IsRequired();
        b.Property(x => x.Phone).HasMaxLength(11).IsRequired();
        b.Property(x => x.Email).HasMaxLength(150);
        b.Property(x => x.Position).HasMaxLength(80).IsRequired();
        b.Property(x => x.Specialty).HasMaxLength(120);
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.HasIndex(x => x.Cpf).IsUnique().HasFilter("is_deleted = false");
    }
}

internal sealed class SupplierConfiguration : IEntityTypeConfiguration<Supplier>
{
    public void Configure(EntityTypeBuilder<Supplier> b)
    {
        b.ToTable("suppliers");
        b.Property(x => x.Name).HasMaxLength(150).IsRequired();
        b.Property(x => x.Document).HasMaxLength(14);
        b.Property(x => x.ContactName).HasMaxLength(150);
        b.Property(x => x.Phone).HasMaxLength(11);
        b.Property(x => x.Email).HasMaxLength(150);
        b.Property(x => x.Notes).HasMaxLength(1000);
        b.HasIndex(x => x.Document).IsUnique().HasFilter("is_deleted = false AND document IS NOT NULL");
    }
}

internal sealed class CategoryConfiguration : IEntityTypeConfiguration<Category>
{
    public void Configure(EntityTypeBuilder<Category> b)
    {
        b.ToTable("categories");
        b.Property(x => x.Kind).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.Name).HasMaxLength(80).IsRequired();
        b.HasIndex(x => new { x.Kind, x.Name }).IsUnique();
    }
}

internal sealed class ServiceOfferingConfiguration : IEntityTypeConfiguration<ServiceOffering>
{
    public void Configure(EntityTypeBuilder<ServiceOffering> b)
    {
        b.ToTable("service_offerings", t =>
        {
            t.HasCheckConstraint("ck_service_offerings_price", "default_price >= 0");
            t.HasCheckConstraint("ck_service_offerings_minutes", "estimated_minutes > 0");
            t.HasCheckConstraint("ck_service_offerings_interval",
                "(recommended_interval_km IS NULL OR recommended_interval_km > 0) AND (recommended_interval_months IS NULL OR recommended_interval_months > 0)");
        });
        b.Property(x => x.Name).HasMaxLength(120).IsRequired();
        b.Property(x => x.Description).HasMaxLength(1000);
        b.Property(x => x.Applicability).HasConversion<string>().HasMaxLength(20);
        b.HasOne(x => x.Category).WithMany().HasForeignKey(x => x.CategoryId).OnDelete(DeleteBehavior.Restrict);
        b.HasIndex(x => x.Name).IsUnique().HasFilter("is_deleted = false");
    }
}
