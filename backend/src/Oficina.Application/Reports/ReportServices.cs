using Microsoft.EntityFrameworkCore;
using Oficina.Application.Auth;
using Oficina.Application.Common;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;
using Oficina.Domain.Common;
using Oficina.Domain.Finance;
using Oficina.Domain.Vehicles;
using Oficina.Domain.WorkOrders;

namespace Oficina.Application.Reports;

public enum ReportColumnType
{
    Text,
    Number,
    Money,
    Date
}

public sealed record ReportColumn(string Label, ReportColumnType Type);

/// <summary>Tabular result shared by the screen and the PDF/Excel exports, so they always show the same numbers.</summary>
public sealed record ReportTable(string Title, DateOnly From, DateOnly To, IReadOnlyList<ReportColumn> Columns, IReadOnlyList<object?[]> Rows);

public sealed record ExportedFile(byte[] Content, string ContentType, string FileName);

public interface IReportExporter
{
    ExportedFile ToPdf(ReportTable report);
    ExportedFile ToExcel(ReportTable report);
}

public sealed record MonthlyResult(string Month, decimal Revenue, decimal Expenses);
public sealed record TopService(string Name, decimal Quantity);
public sealed record ActivityEntry(Guid WorkOrderId, int WorkOrderNumber, string Description, string? UserName, DateTimeOffset CreatedAt);

/// <summary>Financial figures are null for users without permission to see them.</summary>
public sealed record DashboardDto(
    int ServicesPerformed, int VehiclesRegistered, int OpenOrders, int InProgressOrders, int CompletedOrders, int LowStockProducts,
    decimal? MonthRevenue, IReadOnlyList<MonthlyResult>? MonthlyResults, IReadOnlyList<TopService> TopServices,
    IReadOnlyList<ActivityEntry> RecentActivity);

public sealed class DashboardService(IAppDbContext db, ICurrentUser currentUser, TimeProvider clock)
{
    public async Task<DashboardDto> GetAsync(CancellationToken ct)
    {
        var orders = db.WorkOrders.AsNoTracking().IgnoreQueryFilters();
        var counts = await orders.GroupBy(o => o.Status).Select(g => new { Status = g.Key, Count = g.Count() }).ToListAsync(ct);
        int Count(params WorkOrderStatus[] statuses) => counts.Where(c => statuses.Contains(c.Status)).Sum(c => c.Count);

        var performed = db.WorkOrderItems.AsNoTracking()
            .Join(orders.Where(o => o.Status == WorkOrderStatus.Completed || o.Status == WorkOrderStatus.Delivered),
                i => i.WorkOrderId, o => o.Id, (i, _) => i)
            .Where(i => i.Type == WorkOrderItemType.Service);

        var servicesPerformed = await performed.CountAsync(ct);
        var topServices = await performed
            .GroupBy(i => i.Description)
            .Select(g => new { Name = g.Key, Quantity = g.Sum(i => i.Quantity) })
            .OrderByDescending(s => s.Quantity).ThenBy(s => s.Name)
            .Take(5)
            .Select(s => new TopService(s.Name, s.Quantity))
            .ToListAsync(ct);

        var activity = await db.WorkOrderHistory.AsNoTracking()
            .Join(orders, h => h.WorkOrderId, o => o.Id, (h, o) => new { h, o.Number })
            .OrderByDescending(x => x.h.CreatedAt).ThenByDescending(x => x.h.Sequence)
            .Take(10)
            .Select(x => new ActivityEntry(x.h.WorkOrderId, x.Number, x.h.Description, x.h.UserName, x.h.CreatedAt))
            .ToListAsync(ct);

        decimal? monthRevenue = null;
        IReadOnlyList<MonthlyResult>? monthly = null;
        if (currentUser.HasPermission(Permissions.Finance.View))
            (monthRevenue, monthly) = await GetFinancialsAsync(ct);

        return new DashboardDto(servicesPerformed, await db.Vehicles.CountAsync(ct),
            Count(WorkOrderStatus.AwaitingApproval, WorkOrderStatus.Approved),
            Count(WorkOrderStatus.InProgress, WorkOrderStatus.WaitingParts),
            Count(WorkOrderStatus.Completed, WorkOrderStatus.Delivered),
            await db.Products.CountAsync(p => p.IsActive && p.QuantityOnHand <= p.MinimumStock, ct),
            monthRevenue, monthly, topServices, activity);
    }

    private async Task<(decimal, IReadOnlyList<MonthlyResult>)> GetFinancialsAsync(CancellationToken ct)
    {
        var today = BusinessCalendar.Today(clock);
        var currentMonth = new DateOnly(today.Year, today.Month, 1);
        var start = currentMonth.AddMonths(-11);

        var rows = await db.Payments.AsNoTracking()
            .Where(p => p.ReversedAt == null && p.PaidOn >= start)
            .Join(db.FinancialTransactions.AsNoTracking(), p => p.FinancialTransactionId, t => t.Id, (p, t) => new { p.PaidOn, p.Amount, t.Type })
            .GroupBy(x => new { x.PaidOn.Year, x.PaidOn.Month, x.Type })
            .Select(g => new { g.Key.Year, g.Key.Month, g.Key.Type, Total = g.Sum(x => x.Amount) })
            .ToListAsync(ct);

        var months = Enumerable.Range(0, 12).Select(i => start.AddMonths(i)).Select(m => new MonthlyResult(
            $"{m.Year:0000}-{m.Month:00}",
            rows.Where(r => r.Year == m.Year && r.Month == m.Month && r.Type == TransactionType.Receivable).Sum(r => r.Total),
            rows.Where(r => r.Year == m.Year && r.Month == m.Month && r.Type == TransactionType.Payable).Sum(r => r.Total))).ToList();

        return (months[^1].Revenue, months);
    }
}

public sealed class ReportService(IAppDbContext db)
{
    private const int MaxRows = 500;

    private static readonly ReportColumn Text = new("", ReportColumnType.Text);

    public static readonly IReadOnlyDictionary<string, string> Titles = new Dictionary<string, string>
    {
        ["revenue"] = "Faturamento por período",
        ["top-services"] = "Serviços mais realizados",
        ["top-parts"] = "Peças mais utilizadas",
        ["top-customers"] = "Clientes mais recorrentes",
        ["vehicles"] = "Veículos atendidos",
        ["orders-by-status"] = "Ordens de serviço por status",
        ["income-expense"] = "Despesas e receitas",
        ["mechanics"] = "Desempenho dos mecânicos",
        ["commissions"] = "Comissão dos mecânicos",
        ["maintenance"] = "Histórico de manutenção"
    };

    public async Task<ReportTable> BuildAsync(string kind, DateOnly from, DateOnly to, Guid? vehicleId, CancellationToken ct)
    {
        if (!Titles.TryGetValue(kind, out var title)) throw new NotFoundException("Relatório", kind);
        if (from > to) throw new DomainException("A data inicial deve ser anterior à data final.", "invalid_period");

        var (columns, rows) = kind switch
        {
            "revenue" => await RevenueAsync(from, to, ct),
            "top-services" => await TopServicesAsync(from, to, ct),
            "top-parts" => await TopPartsAsync(from, to, ct),
            "top-customers" => await TopCustomersAsync(from, to, ct),
            "vehicles" => await VehiclesAsync(from, to, ct),
            "orders-by-status" => await OrdersByStatusAsync(from, to, ct),
            "income-expense" => await IncomeExpenseAsync(from, to, ct),
            "mechanics" => await MechanicsAsync(from, to, ct),
            "commissions" => await CommissionsAsync(from, to, ct),
            _ => await MaintenanceAsync(from, to, vehicleId, ct)
        };
        return new ReportTable(title, from, to, columns, rows);
    }

    private static ReportColumn T(string label) => Text with { Label = label };
    private static ReportColumn N(string label) => new(label, ReportColumnType.Number);
    private static ReportColumn M(string label) => new(label, ReportColumnType.Money);
    private static ReportColumn D(string label) => new(label, ReportColumnType.Date);

    /// <summary>Orders concluded in the period: the base of the production reports.</summary>
    private IQueryable<WorkOrder> Concluded(DateOnly from, DateOnly to)
    {
        var (start, end) = (BusinessCalendar.StartOfDay(from), BusinessCalendar.StartOfDay(to.AddDays(1)));
        return db.WorkOrders.AsNoTracking().IgnoreQueryFilters()
            .Where(o => o.CompletedAt >= start && o.CompletedAt < end
                        && (o.Status == WorkOrderStatus.Completed || o.Status == WorkOrderStatus.Delivered));
    }

    private async Task<(ReportColumn[], List<object?[]>)> RevenueAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        var rows = await db.Payments.AsNoTracking()
            .Where(p => p.ReversedAt == null && p.PaidOn >= from && p.PaidOn <= to)
            .Join(db.FinancialTransactions.AsNoTracking().Where(t => t.Type == TransactionType.Receivable),
                p => p.FinancialTransactionId, t => t.Id, (p, _) => p)
            .GroupBy(p => new { p.PaidOn.Year, p.PaidOn.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, Count = g.Count(), Total = g.Sum(p => p.Amount) })
            .OrderBy(x => x.Year).ThenBy(x => x.Month)
            .ToListAsync(ct);
        return ([T("Mês"), N("Recebimentos"), M("Valor recebido")],
            rows.Select(r => new object?[] { $"{r.Month:00}/{r.Year}", r.Count, r.Total }).ToList());
    }

    private async Task<(ReportColumn[], List<object?[]>)> TopServicesAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        var rows = await db.WorkOrderItems.AsNoTracking()
            .Where(i => i.Type == WorkOrderItemType.Service)
            .Join(Concluded(from, to), i => i.WorkOrderId, o => o.Id, (i, _) => i)
            .GroupBy(i => i.Description)
            .Select(g => new { Name = g.Key, Quantity = g.Sum(i => i.Quantity), Total = g.Sum(i => i.Total) })
            .OrderByDescending(x => x.Quantity).ThenByDescending(x => x.Total)
            .Take(MaxRows)
            .ToListAsync(ct);
        return ([T("Serviço"), N("Quantidade"), M("Faturado")],
            rows.Select(r => new object?[] { r.Name, r.Quantity, r.Total }).ToList());
    }

    private async Task<(ReportColumn[], List<object?[]>)> TopPartsAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        var rows = await db.WorkOrderItems.AsNoTracking()
            .Where(i => i.Type == WorkOrderItemType.Product && i.StockStatus == ItemStockStatus.Applied)
            .Join(Concluded(from, to), i => i.WorkOrderId, o => o.Id, (i, _) => i)
            .GroupBy(i => i.Description)
            .Select(g => new { Name = g.Key, Quantity = g.Sum(i => i.Quantity), Total = g.Sum(i => i.Total), Cost = g.Sum(i => i.Quantity * i.UnitCost) })
            .OrderByDescending(x => x.Quantity).ThenByDescending(x => x.Total)
            .Take(MaxRows)
            .ToListAsync(ct);
        return ([T("Peça"), N("Quantidade"), M("Faturado"), M("Custo"), M("Margem")],
            rows.Select(r =>
            {
                var cost = decimal.Round(r.Cost, 2, MidpointRounding.AwayFromZero);
                return new object?[] { r.Name, r.Quantity, r.Total, cost, r.Total - cost };
            }).ToList());
    }

    private async Task<(ReportColumn[], List<object?[]>)> TopCustomersAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        var rows = await Concluded(from, to)
            .GroupBy(o => new { o.CustomerId, o.Customer!.Name })
            .Select(g => new { g.Key.Name, Count = g.Count(), Total = g.Sum(o => o.Total) })
            .OrderByDescending(x => x.Count).ThenByDescending(x => x.Total)
            .Take(MaxRows)
            .ToListAsync(ct);
        return ([T("Cliente"), N("Ordens de serviço"), M("Total")],
            rows.Select(r => new object?[] { r.Name, r.Count, r.Total }).ToList());
    }

    private async Task<(ReportColumn[], List<object?[]>)> VehiclesAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        var rows = await Concluded(from, to)
            .GroupBy(o => new { o.VehicleId, o.Vehicle!.Plate, o.Vehicle.Brand, o.Vehicle.Model, o.Vehicle.Type, Customer = o.Customer!.Name })
            .Select(g => new { g.Key.Plate, g.Key.Brand, g.Key.Model, g.Key.Type, g.Key.Customer, Count = g.Count(), Total = g.Sum(o => o.Total) })
            .OrderByDescending(x => x.Count).ThenBy(x => x.Plate)
            .Take(MaxRows)
            .ToListAsync(ct);
        return ([T("Placa"), T("Veículo"), T("Tipo"), T("Cliente"), N("Atendimentos"), M("Total")],
            rows.Select(r => new object?[]
            {
                r.Plate, $"{r.Brand} {r.Model}", r.Type == VehicleType.Car ? "Carro" : "Moto", r.Customer, r.Count, r.Total
            }).ToList());
    }

    private async Task<(ReportColumn[], List<object?[]>)> OrdersByStatusAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        var (start, end) = (BusinessCalendar.StartOfDay(from), BusinessCalendar.StartOfDay(to.AddDays(1)));
        var rows = await db.WorkOrders.AsNoTracking().IgnoreQueryFilters()
            .Where(o => o.CreatedAt >= start && o.CreatedAt < end)
            .GroupBy(o => o.Status)
            .Select(g => new { Status = g.Key, Count = g.Count(), Total = g.Sum(o => o.Total) })
            .ToListAsync(ct);
        return ([T("Status"), N("Quantidade"), M("Valor")],
            rows.OrderBy(r => r.Status).Select(r => new object?[] { WorkOrder.StatusName(r.Status), r.Count, r.Total }).ToList());
    }

    private async Task<(ReportColumn[], List<object?[]>)> IncomeExpenseAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        var rows = await db.Payments.AsNoTracking()
            .Where(p => p.ReversedAt == null && p.PaidOn >= from && p.PaidOn <= to)
            .Join(db.FinancialTransactions.AsNoTracking(), p => p.FinancialTransactionId, t => t.Id, (p, t) => new { p.Amount, t.Type, Category = t.Category!.Name })
            .GroupBy(x => new { x.Type, x.Category })
            .Select(g => new { g.Key.Type, g.Key.Category, Total = g.Sum(x => x.Amount) })
            .OrderBy(x => x.Type).ThenByDescending(x => x.Total)
            .ToListAsync(ct);
        return ([T("Tipo"), T("Categoria"), M("Valor")],
            rows.Select(r => new object?[] { r.Type == TransactionType.Receivable ? "Receita" : "Despesa", r.Category, r.Total }).ToList());
    }

    private async Task<(ReportColumn[], List<object?[]>)> MechanicsAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        var rows = await db.WorkOrderItems.AsNoTracking()
            .Where(i => i.MechanicId != null)
            .Join(Concluded(from, to), i => i.WorkOrderId, o => o.Id, (i, o) => new { i.MechanicId, i.Total, OrderId = o.Id })
            .Join(db.Employees.AsNoTracking().IgnoreQueryFilters(), x => x.MechanicId, e => e.Id, (x, e) => new { e.Name, x.Total, x.OrderId })
            .GroupBy(x => x.Name)
            .Select(g => new { Name = g.Key, Orders = g.Select(x => x.OrderId).Distinct().Count(), Items = g.Count(), Total = g.Sum(x => x.Total) })
            .OrderByDescending(x => x.Total)
            .ToListAsync(ct);
        return ([T("Mecânico"), N("Ordens de serviço"), N("Serviços executados"), M("Valor produzido")],
            rows.Select(r => new object?[] { r.Name, r.Orders, r.Items, r.Total }).ToList());
    }

    /// <summary>
    /// Commission on services and labor (not parts) of orders concluded in the period,
    /// using each employee's current commission percentage.
    /// </summary>
    private async Task<(ReportColumn[], List<object?[]>)> CommissionsAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        var rows = await db.WorkOrderItems.AsNoTracking()
            .Where(i => i.MechanicId != null && i.Type != WorkOrderItemType.Product)
            .Join(Concluded(from, to), i => i.WorkOrderId, o => o.Id, (i, o) => new { i.MechanicId, i.Total, OrderId = o.Id })
            .Join(db.Employees.AsNoTracking().IgnoreQueryFilters(), x => x.MechanicId, e => e.Id,
                (x, e) => new { e.Name, e.CommissionPercent, x.Total, x.OrderId })
            .GroupBy(x => new { x.Name, x.CommissionPercent })
            .Select(g => new { g.Key.Name, g.Key.CommissionPercent, Orders = g.Select(x => x.OrderId).Distinct().Count(), Base = g.Sum(x => x.Total) })
            .OrderBy(x => x.Name)
            .ToListAsync(ct);
        return ([T("Mecânico"), N("Ordens de serviço"), M("Base (serviços e mão de obra)"), N("Comissão (%)"), M("Comissão")],
            rows.Select(r => new object?[]
            {
                r.Name, r.Orders, r.Base, r.CommissionPercent,
                decimal.Round(r.Base * r.CommissionPercent / 100, 2, MidpointRounding.AwayFromZero)
            }).ToList());
    }

    private async Task<(ReportColumn[], List<object?[]>)> MaintenanceAsync(DateOnly from, DateOnly to, Guid? vehicleId, CancellationToken ct)
    {
        var records = db.MaintenanceRecords.AsNoTracking().IgnoreQueryFilters().Where(m => m.Date >= from && m.Date <= to);
        if (vehicleId is { } id) records = records.Where(m => m.VehicleId == id);

        var rows = await records
            .Join(db.Vehicles.AsNoTracking().IgnoreQueryFilters(), m => m.VehicleId, v => v.Id, (m, v) => new
            {
                m.Date, v.Plate, v.Brand, v.Model, m.Mileage, m.Summary,
                Number = m.WorkOrder != null ? (int?)m.WorkOrder.Number : null
            })
            .OrderByDescending(x => x.Date).ThenBy(x => x.Plate)
            .Take(MaxRows)
            .ToListAsync(ct);
        return ([D("Data"), T("Placa"), T("Veículo"), N("Km"), T("Serviços"), T("Origem")],
            rows.Select(r => new object?[]
            {
                r.Date, r.Plate, $"{r.Brand} {r.Model}", r.Mileage, r.Summary, r.Number is { } n ? $"OS-{n:000000}" : "Externa"
            }).ToList());
    }
}
