using Microsoft.EntityFrameworkCore;
using Oficina.Application.Common;
using Oficina.Application.Common.Abstractions;
using Oficina.Domain.WorkOrders;

namespace Oficina.Application.WorkOrders;

public enum ReminderStatus
{
    /// <summary>The recommended mileage or date has been reached.</summary>
    Due,
    /// <summary>Less than <see cref="MaintenanceReminderService.SoonKm"/> km or <see cref="MaintenanceReminderService.SoonDays"/> days left.</summary>
    Soon
}

public sealed record MaintenanceReminderDto(
    Guid VehicleId, string Plate, string Brand, string Model, int CurrentMileage,
    Guid CustomerId, string CustomerName, string ContactPhone,
    Guid ServiceOfferingId, string ServiceName, DateOnly LastDate, int LastMileage,
    int? DueMileage, DateOnly? DueDate, ReminderStatus Status);

/// <summary>
/// Preventive maintenance reminders: for each vehicle and each catalog service with a recommended interval,
/// the last delivered work order with that service tells when the next one is due.
/// </summary>
public sealed class MaintenanceReminderService(IAppDbContext db, TimeProvider clock)
{
    public const int SoonKm = 1_000;
    public const int SoonDays = 30;

    public async Task<IReadOnlyList<MaintenanceReminderDto>> ListAsync(Guid? vehicleId, CancellationToken ct)
    {
        var performed = await (
                from item in db.WorkOrderItems.AsNoTracking()
                join order in db.WorkOrders.AsNoTracking().IgnoreQueryFilters() on item.WorkOrderId equals order.Id
                join service in db.ServiceOfferings.AsNoTracking() on item.ServiceOfferingId equals service.Id
                join vehicle in db.Vehicles.AsNoTracking() on order.VehicleId equals vehicle.Id
                join customer in db.Customers.AsNoTracking() on vehicle.CustomerId equals customer.Id
                where order.Status == WorkOrderStatus.Delivered
                      && service.IsActive
                      && (service.RecommendedIntervalKm != null || service.RecommendedIntervalMonths != null)
                      && (vehicleId == null || vehicle.Id == vehicleId)
                select new
                {
                    VehicleId = vehicle.Id, vehicle.Plate, vehicle.Brand, vehicle.Model, vehicle.CurrentMileage,
                    CustomerId = customer.Id, CustomerName = customer.Name, Contact = customer.WhatsApp ?? customer.Phone,
                    ServiceId = service.Id, ServiceName = service.Name, service.RecommendedIntervalKm, service.RecommendedIntervalMonths,
                    order.DeliveredAt, order.EntryMileage
                })
            .ToListAsync(ct);

        var today = BusinessCalendar.Today(clock);
        var reminders = new List<MaintenanceReminderDto>();

        foreach (var last in performed.GroupBy(p => (p.VehicleId, p.ServiceId)).Select(g => g.MaxBy(p => p.DeliveredAt)!))
        {
            var lastDate = BusinessCalendar.ToLocalDate(last.DeliveredAt!.Value);
            int? dueKm = last.RecommendedIntervalKm is { } km ? last.EntryMileage + km : null;
            DateOnly? dueDate = last.RecommendedIntervalMonths is { } months ? lastDate.AddMonths(months) : null;

            var due = (dueKm is { } k && last.CurrentMileage >= k) || (dueDate is { } d && today >= d);
            var soon = (dueKm is { } ks && last.CurrentMileage >= ks - SoonKm) || (dueDate is { } ds && today >= ds.AddDays(-SoonDays));
            if (!due && !soon) continue;

            reminders.Add(new MaintenanceReminderDto(last.VehicleId, last.Plate, last.Brand, last.Model, last.CurrentMileage,
                last.CustomerId, last.CustomerName, last.Contact, last.ServiceId, last.ServiceName, lastDate, last.EntryMileage,
                dueKm, dueDate, due ? ReminderStatus.Due : ReminderStatus.Soon));
        }

        return reminders
            .OrderBy(r => r.Status)
            .ThenBy(r => r.DueDate ?? DateOnly.MaxValue)
            .ThenBy(r => r.Plate)
            .ToList();
    }
}
