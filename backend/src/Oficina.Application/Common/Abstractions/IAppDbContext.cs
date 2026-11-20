using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Oficina.Domain.Catalog;
using Oficina.Domain.Customers;
using Oficina.Domain.Finance;
using Oficina.Domain.Inventory;
using Oficina.Domain.People;
using Oficina.Domain.Scheduling;
using Oficina.Domain.Vehicles;
using Oficina.Domain.WorkOrders;

namespace Oficina.Application.Common.Abstractions;

/// <summary>
/// Persistence contract used by the application services. EF Core's DbContext already is a
/// unit of work + repository, so we expose it through this interface instead of generic repositories.
/// </summary>
public interface IAppDbContext
{
    DbSet<Customer> Customers { get; }
    DbSet<Vehicle> Vehicles { get; }
    DbSet<Employee> Employees { get; }
    DbSet<Supplier> Suppliers { get; }
    DbSet<Category> Categories { get; }
    DbSet<ServiceOffering> ServiceOfferings { get; }
    DbSet<Product> Products { get; }
    DbSet<StockMovement> StockMovements { get; }
    DbSet<PurchaseOrder> PurchaseOrders { get; }
    DbSet<PurchaseOrderItem> PurchaseOrderItems { get; }
    DbSet<WorkOrder> WorkOrders { get; }
    DbSet<WorkOrderItem> WorkOrderItems { get; }
    DbSet<WorkOrderHistory> WorkOrderHistory { get; }
    DbSet<MaintenanceRecord> MaintenanceRecords { get; }
    DbSet<VehicleInspection> VehicleInspections { get; }
    DbSet<WorkOrderPhoto> WorkOrderPhotos { get; }
    DbSet<FinancialTransaction> FinancialTransactions { get; }
    DbSet<Payment> Payments { get; }
    DbSet<Appointment> Appointments { get; }

    /// <summary>Explicit transactions for operations that span several writes (stock, finance).</summary>
    DatabaseFacade Database { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
