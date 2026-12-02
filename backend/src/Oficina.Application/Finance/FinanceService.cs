using Microsoft.EntityFrameworkCore;
using Oficina.Application.Common;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;
using Oficina.Application.Common.Observability;
using Oficina.Application.Inventory;
using Oficina.Application.WorkOrders;
using Oficina.Domain.Catalog;
using Oficina.Domain.Common;
using Oficina.Domain.Finance;
using Oficina.Domain.WorkOrders;

namespace Oficina.Application.Finance;

public sealed class FinanceService(
    IAppDbContext db, StockService stock, WorkOrderService workOrders, ICurrentUser currentUser, TimeProvider clock)
{
    private const string DefaultRevenueCategory = "Serviços";

    private DateOnly Today => BusinessCalendar.Today(clock);
    private WorkOrderActor Actor => new(currentUser.UserId, currentUser.Name, clock.GetUtcNow());

    /// <summary>Turns a completed work order into accounts receivable. An order can only be invoiced once.</summary>
    public async Task<WorkOrderDetails> InvoiceWorkOrderAsync(Guid workOrderId, InvoiceWorkOrderRequest request, CancellationToken ct)
    {
        await db.InTransactionAsync(async () =>
        {
            var order = await db.WorkOrders.IgnoreQueryFilters().Include(o => o.History)
                            .SingleOrDefaultAsync(o => o.Id == workOrderId, ct)
                        ?? throw new NotFoundException("Ordem de serviço", workOrderId);
            if (order.Total <= 0) throw new DomainException("Esta ordem de serviço não tem valor a faturar.", "invalid_amount");

            var category = await db.Categories
                               .Where(c => c.Kind == CategoryKind.Revenue)
                               .OrderByDescending(c => c.Name == DefaultRevenueCategory)
                               .FirstOrDefaultAsync(ct)
                           ?? throw new DomainException("Cadastre uma categoria de receita antes de faturar.", "category_required");

            order.MarkInvoiced(request.Installments, Actor);

            var installments = FinancialTransaction.CreateInstallments(TransactionType.Receivable, category.Id, $"OS-{order.Number:000000}",
                order.Total, request.Installments, request.FirstDueDate, order.Id, order.CustomerId);
            db.FinancialTransactions.AddRange(installments);

            if (request.ReceiveFirstInstallmentWith is { } method)
            {
                var first = installments[0];
                first.RegisterPayment(first.Amount, method, Today, "Recebido no faturamento", currentUser.UserId, currentUser.Name);
                OficinaTelemetry.PaymentsRegistered.Add(1, new KeyValuePair<string, object?>("type", first.Type.ToString()));
            }

            await db.SaveChangesAsync(ct);
        }, ct);

        return await workOrders.GetAsync(workOrderId, ct);
    }

    /// <summary>Undoes an invoice with no money received yet, so the order can be corrected and invoiced again.</summary>
    public async Task<WorkOrderDetails> CancelInvoiceAsync(Guid workOrderId, string reason, CancellationToken ct)
    {
        await db.InTransactionAsync(async () =>
        {
            var order = await db.WorkOrders.IgnoreQueryFilters().Include(o => o.History)
                            .SingleOrDefaultAsync(o => o.Id == workOrderId, ct)
                        ?? throw new NotFoundException("Ordem de serviço", workOrderId);
            if (order.InvoicedAt is null) throw new DomainException("Esta ordem de serviço não foi faturada.", "not_invoiced");

            var transactions = await db.FinancialTransactions
                .Where(t => t.WorkOrderId == workOrderId && t.Status != TransactionStatus.Canceled).ToListAsync(ct);
            foreach (var transaction in transactions) transaction.Cancel(reason);

            order.ClearInvoice(Actor);
            await db.SaveChangesAsync(ct);
        }, ct);

        return await workOrders.GetAsync(workOrderId, ct);
    }

    public async Task<IReadOnlyList<TransactionListItem>> CreateAsync(CreateTransactionRequest r, CancellationToken ct)
    {
        var expectedKind = r.Type == TransactionType.Receivable ? CategoryKind.Revenue : CategoryKind.Expense;
        if (!await db.Categories.AnyAsync(c => c.Id == r.CategoryId && c.Kind == expectedKind, ct))
            throw new NotFoundException("Categoria", r.CategoryId);
        if (r.CustomerId is { } customerId && !await db.Customers.AnyAsync(c => c.Id == customerId, ct))
            throw new NotFoundException("Cliente", customerId);
        if (r.SupplierId is { } supplierId && !await db.Suppliers.AnyAsync(s => s.Id == supplierId, ct))
            throw new NotFoundException("Fornecedor", supplierId);

        var installments = FinancialTransaction.CreateInstallments(r.Type, r.CategoryId, r.Description, r.Amount, r.Installments,
            r.FirstDueDate, null, r.CustomerId, r.SupplierId, r.Type == TransactionType.Payable && r.IsInventoryPurchase);
        db.FinancialTransactions.AddRange(installments);
        await db.SaveChangesAsync(ct);

        var ids = installments.Select(t => t.Id).ToList();
        return await Project(db.FinancialTransactions.Where(t => ids.Contains(t.Id)).OrderBy(t => t.InstallmentNumber)).ToListAsync(ct);
    }

    /// <summary>Goods received and the bill to pay for them, in one transaction.</summary>
    public Task<StockMovementDto> RegisterStockPurchaseAsync(Guid productId, StockPurchaseRequest r, CancellationToken ct) =>
        db.InTransactionAsync(async () =>
        {
            if (!await db.Categories.AnyAsync(c => c.Id == r.ExpenseCategoryId && c.Kind == CategoryKind.Expense, ct))
                throw new NotFoundException("Categoria de despesa", r.ExpenseCategoryId);

            var movement = await stock.EntryAsync(productId, new StockEntryRequest(r.Quantity, r.UnitCost, r.SupplierId, r.Reason), ct);
            var total = decimal.Round(r.Quantity * r.UnitCost, 2, MidpointRounding.AwayFromZero);
            db.FinancialTransactions.AddRange(FinancialTransaction.CreateInstallments(TransactionType.Payable, r.ExpenseCategoryId,
                $"Compra: {movement.ProductName}", total, r.Installments, r.DueDate, supplierId: r.SupplierId, isInventoryPurchase: true));
            await db.SaveChangesAsync(ct);
            return movement;
        }, ct);

    private static readonly SortColumns<FinancialTransaction> Sorts = new("dueDate",
        ("dueDate", t => t.DueDate),
        ("description", t => t.Description),
        ("amount", t => t.Amount),
        ("remaining", t => t.Amount - t.PaidAmount),
        ("status", t => t.Status));

    public Task<PagedResult<TransactionListItem>> ListAsync(TransactionQuery q, CancellationToken ct)
    {
        var today = Today;
        var query = db.FinancialTransactions.AsNoTracking().IgnoreQueryFilters();
        if (q.Type is { } type) query = query.Where(t => t.Type == type);
        if (q.Status is { } status) query = query.Where(t => t.Status == status);
        if (q.WorkOrderId is { } workOrderId) query = query.Where(t => t.WorkOrderId == workOrderId);
        if (q.DueFrom is { } from) query = query.Where(t => t.DueDate >= from);
        if (q.DueTo is { } to) query = query.Where(t => t.DueDate <= to);
        if (q.Pending == true) query = query.Where(t => t.Status == TransactionStatus.Open || t.Status == TransactionStatus.PartiallyPaid);
        if (q.Overdue == true)
            query = query.Where(t => t.DueDate < today && (t.Status == TransactionStatus.Open || t.Status == TransactionStatus.PartiallyPaid));
        if (q.Like is { } like)
            query = query.Where(t => EF.Functions.ILike(t.Description, like)
                                     || (t.Customer != null && EF.Functions.ILike(t.Customer.Name, like))
                                     || (t.Supplier != null && EF.Functions.ILike(t.Supplier.Name, like)));

        return Project(Sorts.Apply(query, q.Sort).ThenBy(t => t.Id)).ToPagedAsync(q, ct);
    }

    public async Task<TransactionDetails> GetAsync(Guid id, CancellationToken ct)
    {
        var item = await Project(db.FinancialTransactions.AsNoTracking().IgnoreQueryFilters().Where(t => t.Id == id)).SingleOrDefaultAsync(ct)
                   ?? throw new NotFoundException("Conta", id);
        var extra = await db.FinancialTransactions.AsNoTracking().IgnoreQueryFilters().Where(t => t.Id == id)
            .Select(t => new
            {
                t.CancelReason,
                ContactPhone = t.Customer != null ? t.Customer.WhatsApp ?? t.Customer.Phone : t.Supplier != null ? t.Supplier.Phone : null,
                Payments = t.Payments.OrderByDescending(p => p.PaidOn).ThenByDescending(p => p.CreatedAt)
                    .Select(p => new PaymentDto(p.Id, p.Amount, p.Method, p.PaidOn, p.Notes, p.UserName, p.ReversedAt, p.ReversalReason)).ToList()
            }).SingleAsync(ct);
        return new TransactionDetails(item, extra.CancelReason, extra.Payments, extra.ContactPhone);
    }

    public async Task<TransactionDetails> RegisterPaymentAsync(Guid id, RegisterPaymentRequest r, CancellationToken ct)
    {
        var transaction = await LoadAsync(id, ct);
        transaction.RegisterPayment(r.Amount, r.Method, r.PaidOn, r.Notes, currentUser.UserId, currentUser.Name);
        await db.SaveChangesAsync(ct);
        OficinaTelemetry.PaymentsRegistered.Add(1, new KeyValuePair<string, object?>("type", transaction.Type.ToString()));
        return await GetAsync(id, ct);
    }

    public async Task<TransactionDetails> ReversePaymentAsync(Guid id, Guid paymentId, string reason, CancellationToken ct)
    {
        var transaction = await LoadAsync(id, ct);
        transaction.ReversePayment(paymentId, reason, clock.GetUtcNow());
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<TransactionDetails> CancelAsync(Guid id, string reason, CancellationToken ct)
    {
        var transaction = await LoadAsync(id, ct);
        if (transaction.WorkOrderId is not null)
            throw new DomainException("Contas geradas por ordem de serviço são canceladas pelo cancelamento do faturamento.", "linked_to_work_order");
        transaction.Cancel(reason);
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<FinancialSummary> GetSummaryAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        var today = Today;
        var (start, end) = (BusinessCalendar.StartOfDay(from), BusinessCalendar.StartOfDay(to.AddDays(1)));

        var orders = db.WorkOrders.AsNoTracking().IgnoreQueryFilters();
        var forecast = await orders.Where(o => o.Status == WorkOrderStatus.AwaitingApproval).SumAsync(o => o.Total, ct);
        var approved = await orders
            .Where(o => o.InvoicedAt == null && (o.Status == WorkOrderStatus.Approved || o.Status == WorkOrderStatus.InProgress
                        || o.Status == WorkOrderStatus.WaitingParts || o.Status == WorkOrderStatus.Completed || o.Status == WorkOrderStatus.Delivered))
            .SumAsync(o => o.Total, ct);

        var open = await db.FinancialTransactions.AsNoTracking()
            .Where(t => t.Status == TransactionStatus.Open || t.Status == TransactionStatus.PartiallyPaid)
            .GroupBy(t => new { t.Type, Overdue = t.DueDate < today })
            .Select(g => new { g.Key.Type, g.Key.Overdue, Total = g.Sum(t => t.Amount - t.PaidAmount) })
            .ToListAsync(ct);
        decimal OpenTotal(TransactionType type, bool? overdue = null) =>
            open.Where(x => x.Type == type && (overdue == null || x.Overdue == overdue)).Sum(x => x.Total);

        var payments = await db.Payments.AsNoTracking()
            .Where(p => p.ReversedAt == null && p.PaidOn >= from && p.PaidOn <= to)
            .Join(db.FinancialTransactions.AsNoTracking(), p => p.FinancialTransactionId, t => t.Id,
                (p, t) => new { t.Type, t.IsInventoryPurchase, p.Amount })
            .GroupBy(x => new { x.Type, x.IsInventoryPurchase })
            .Select(g => new { g.Key.Type, g.Key.IsInventoryPurchase, Total = g.Sum(x => x.Amount) })
            .ToListAsync(ct);
        var received = payments.Where(x => x.Type == TransactionType.Receivable).Sum(x => x.Total);
        var paid = payments.Where(x => x.Type == TransactionType.Payable).Sum(x => x.Total);
        var operating = payments.Where(x => x.Type == TransactionType.Payable && !x.IsInventoryPurchase).Sum(x => x.Total);

        // Cost of the parts used in orders concluded in the period.
        var partsCost = await db.WorkOrders.AsNoTracking().IgnoreQueryFilters()
            .Where(o => o.CompletedAt >= start && o.CompletedAt < end && o.Status != WorkOrderStatus.Canceled)
            .SelectMany(o => o.Items)
            .Where(i => i.StockStatus == ItemStockStatus.Applied)
            .SumAsync(i => i.Quantity * i.UnitCost, ct);
        partsCost = decimal.Round(partsCost, 2, MidpointRounding.AwayFromZero);

        return new FinancialSummary(from, to, forecast, approved, OpenTotal(TransactionType.Receivable), OpenTotal(TransactionType.Receivable, true),
            OpenTotal(TransactionType.Payable), OpenTotal(TransactionType.Payable, true), received, paid, operating, partsCost,
            received - operating - partsCost);
    }

    public async Task<CashFlowReport> GetCashFlowAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        var flows = db.Payments.AsNoTracking()
            .Where(p => p.ReversedAt == null)
            .Join(db.FinancialTransactions.AsNoTracking(), p => p.FinancialTransactionId, t => t.Id, (p, t) => new { p.PaidOn, p.Amount, t.Type });

        var opening = await flows.Where(x => x.PaidOn < from)
            .SumAsync(x => x.Type == TransactionType.Receivable ? x.Amount : -x.Amount, ct);

        var daily = await flows.Where(x => x.PaidOn >= from && x.PaidOn <= to)
            .GroupBy(x => x.PaidOn)
            .Select(g => new
            {
                Date = g.Key,
                Inflow = g.Where(x => x.Type == TransactionType.Receivable).Sum(x => x.Amount),
                Outflow = g.Where(x => x.Type == TransactionType.Payable).Sum(x => x.Amount)
            })
            .OrderBy(x => x.Date)
            .ToListAsync(ct);

        var balance = opening;
        var days = daily.Select(d =>
        {
            balance += d.Inflow - d.Outflow;
            return new CashFlowDay(d.Date, d.Inflow, d.Outflow, d.Inflow - d.Outflow, balance);
        }).ToList();

        return new CashFlowReport(from, to, opening, balance, days);
    }

    private async Task<FinancialTransaction> LoadAsync(Guid id, CancellationToken ct) =>
        await db.FinancialTransactions.Include(t => t.Payments).SingleOrDefaultAsync(t => t.Id == id, ct)
        ?? throw new NotFoundException("Conta", id);

    private IQueryable<TransactionListItem> Project(IQueryable<FinancialTransaction> query)
    {
        var today = Today;
        return query.Select(t => new TransactionListItem(t.Id, t.Type, t.Status,
            t.DueDate < today && (t.Status == TransactionStatus.Open || t.Status == TransactionStatus.PartiallyPaid),
            t.Description, t.CategoryId, t.Category!.Name, t.CustomerId, t.Customer != null ? t.Customer.Name : null,
            t.SupplierId, t.Supplier != null ? t.Supplier.Name : null, t.WorkOrderId, t.WorkOrder != null ? t.WorkOrder.Number : null,
            t.Amount, t.PaidAmount, t.Amount - t.PaidAmount, t.DueDate, t.InstallmentNumber, t.InstallmentCount));
    }
}
