using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Oficina.Domain.Scheduling;

namespace Oficina.Infrastructure.Persistence.Configurations;

internal sealed class AppointmentConfiguration : IEntityTypeConfiguration<Appointment>
{
    /// <summary>Created in the migration with raw SQL (EF Core does not model exclusion constraints).</summary>
    public const string NoOverlapConstraint = "ex_appointments_mechanic_no_overlap";

    public void Configure(EntityTypeBuilder<Appointment> b)
    {
        b.ToTable("appointments", t => t.HasCheckConstraint("ck_appointments_period", "ends_at > starts_at"));
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.Description).HasMaxLength(500).IsRequired();
        b.Property(x => x.CancelReason).HasMaxLength(500);
        b.Property(x => x.Version).IsRowVersion();
        b.Ignore(x => x.DurationMinutes);

        b.HasOne(x => x.Customer).WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(x => x.Vehicle).WithMany().HasForeignKey(x => x.VehicleId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne(x => x.Mechanic).WithMany().HasForeignKey(x => x.MechanicId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Oficina.Domain.WorkOrders.WorkOrder>().WithMany().HasForeignKey(x => x.WorkOrderId).OnDelete(DeleteBehavior.Restrict);

        b.HasIndex(x => x.StartsAt);
        b.HasIndex(x => new { x.MechanicId, x.StartsAt });
    }
}
