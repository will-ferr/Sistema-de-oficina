using FluentValidation;
using Microsoft.Extensions.DependencyInjection;
using Oficina.Application.Catalog;
using Oficina.Application.Customers;
using Oficina.Application.Finance;
using Oficina.Application.Inventory;
using Oficina.Application.People;
using Oficina.Application.Reports;
using Oficina.Application.Scheduling;
using Oficina.Application.Vehicles;
using Oficina.Application.WorkOrders;

namespace Oficina.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddValidatorsFromAssembly(typeof(DependencyInjection).Assembly, includeInternalTypes: true);

        services.AddScoped<CustomerService>();
        services.AddScoped<VehicleService>();
        services.AddScoped<EmployeeService>();
        services.AddScoped<SupplierService>();
        services.AddScoped<CategoryService>();
        services.AddScoped<ServiceOfferingService>();
        services.AddScoped<StockService>();
        services.AddScoped<ProductService>();
        services.AddScoped<PurchaseOrderService>();
        services.AddScoped<WorkOrderService>();
        services.AddScoped<MaintenanceService>();
        services.AddScoped<MaintenanceReminderService>();
        services.AddScoped<QuoteService>();
        services.AddScoped<AppointmentService>();
        services.AddScoped<IntakeService>();
        services.AddScoped<FinanceService>();
        services.AddScoped<DashboardService>();
        services.AddScoped<ReportService>();

        return services;
    }
}
