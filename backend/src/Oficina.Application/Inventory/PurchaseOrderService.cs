using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Oficina.Application.Common;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;
using Oficina.Domain.Catalog;
using Oficina.Domain.Common;
using Oficina.Domain.Finance;
using Oficina.Domain.Inventory;

namespace Oficina.Application.Inventory;

public sealed record PurchaseOrderItemInput(Guid ProductId, decimal Quantity, decimal UnitCost);

public sealed record PurchaseOrderInput(Guid SupplierId, DateOnly? ExpectedAt, string? Notes, IReadOnlyList<PurchaseOrderItemInput> Items);

public sealed record ReceivePurchaseOrderRequest(
    IReadOnlyList<PurchaseOrderItemInput> Items,
    /// <summary>When informed, a bill to pay is created for the received goods.</summary>
    Guid? ExpenseCategoryId, DateOnly? DueDate, int Installments = 1);

public sealed record PurchaseSuggestion(
    Guid ProductId, string Sku, string Name, string Unit, decimal QuantityOnHand, decimal MinimumStock, decimal SuggestedQuantity, decimal UnitCost);

public sealed record PurchaseOrderItemDto(
    Guid ProductId, string Description, string Unit, decimal Quantity, decimal UnitCost, decimal Total, decimal? ReceivedQuantity);

public sealed record PurchaseOrderListItem(
    Guid Id, int Number, PurchaseOrderStatus Status, Guid SupplierId, string SupplierName, int ItemCount, decimal Total,
    DateOnly? ExpectedAt, DateTimeOffset CreatedAt);

public sealed record PurchaseOrderDetails(
    Guid Id, int Number, PurchaseOrderStatus Status, Guid SupplierId, string SupplierName, string? SupplierContact, string? SupplierPhone,
    DateOnly? ExpectedAt, string? Notes, decimal Total, DateTimeOffset CreatedAt, DateTimeOffset? SentAt, DateTimeOffset? ReceivedAt,
    DateTimeOffset? CanceledAt, IReadOnlyList<PurchaseOrderItemDto> Items);

public sealed record PurchaseOrderQuery : PageQuery
{
    public PurchaseOrderStatus? Status { get; init; }
}

public sealed record PurchaseOrderDocument(WorkshopOptions Workshop, PurchaseOrderDetails Order);

public interface IPurchaseOrderPdfGenerator
{
    byte[] Generate(PurchaseOrderDocument document);
}

public sealed class PurchaseOrderInputValidator : AbstractValidator<PurchaseOrderInput>
{
    public PurchaseOrderInputValidator()
    {
        RuleFor(x => x.SupplierId).NotEmpty().WithMessage("Selecione o fornecedor.");
        RuleFor(x => x.Notes).OptionalText(1000);
        RuleFor(x => x.Items).NotEmpty().WithMessage("Adicione ao menos um produto ao pedido.");
        RuleForEach(x => x.Items).ChildRules(item =>
        {
            item.RuleFor(i => i.ProductId).NotEmpty();
            item.RuleFor(i => i.Quantity).GreaterThan(0).WithMessage("A quantidade deve ser maior que zero.")
                .PrecisionScale(18, 3, true).WithMessage("Use no máximo 3 casas decimais.");
            item.RuleFor(i => i.UnitCost).Money("O custo unitário");
        });
    }
}

public sealed class ReceivePurchaseOrderRequestValidator : AbstractValidator<ReceivePurchaseOrderRequest>
{
    public ReceivePurchaseOrderRequestValidator()
    {
        RuleFor(x => x.Items).NotEmpty().WithMessage("Informe os produtos recebidos.");
        RuleForEach(x => x.Items).ChildRules(item =>
        {
            item.RuleFor(i => i.Quantity).GreaterThanOrEqualTo(0).WithMessage("A quantidade recebida não pode ser negativa.")
                .PrecisionScale(18, 3, true).WithMessage("Use no máximo 3 casas decimais.");
            item.RuleFor(i => i.UnitCost).Money("O custo unitário");
        });
        RuleFor(x => x.DueDate).NotNull().WithMessage("Informe o vencimento da conta a pagar.").When(x => x.ExpenseCategoryId.HasValue);
        RuleFor(x => x.Installments).InclusiveBetween(1, 48).WithMessage("O parcelamento deve ser de 1 a 48 vezes.");
    }
}

public sealed class PurchaseOrderService(
    IAppDbContext db, StockService stock, IPurchaseOrderPdfGenerator pdf, IOptions<WorkshopOptions> workshop, TimeProvider clock)
{
    /// <summary>Active products at or below the minimum stock; the suggestion refills them to twice the minimum.</summary>
    public async Task<IReadOnlyList<PurchaseSuggestion>> SuggestAsync(Guid? supplierId, CancellationToken ct)
    {
        var products = await db.Products.AsNoTracking()
            .Where(p => p.IsActive && p.QuantityOnHand <= p.MinimumStock && (supplierId == null || p.SupplierId == supplierId))
            .OrderBy(p => p.Name)
            .Select(p => new { p.Id, p.Sku, p.Name, p.Unit, p.QuantityOnHand, p.MinimumStock, p.CostPrice })
            .ToListAsync(ct);

        return products.Select(p => new PurchaseSuggestion(p.Id, p.Sku, p.Name, p.Unit, p.QuantityOnHand, p.MinimumStock,
            Math.Max(decimal.Ceiling(p.MinimumStock * 2 - p.QuantityOnHand), 1), p.CostPrice)).ToList();
    }

    private static readonly SortColumns<PurchaseOrder> Sorts = new("-number",
        ("number", o => o.Number),
        ("supplier", o => o.Supplier!.Name),
        ("status", o => o.Status),
        ("expectedAt", o => o.ExpectedAt),
        ("total", o => o.Items.Sum(i => Math.Round(i.Quantity * i.UnitCost, 2))));

    public Task<PagedResult<PurchaseOrderListItem>> ListAsync(PurchaseOrderQuery query, CancellationToken ct)
    {
        var orders = db.PurchaseOrders.AsNoTracking().IgnoreQueryFilters();
        if (query.Status is { } status) orders = orders.Where(o => o.Status == status);
        if (query.Like is { } like)
        {
            var hasNumber = int.TryParse(query.SearchDigits, out var number);
            orders = orders.Where(o => EF.Functions.ILike(o.Supplier!.Name, like) || (hasNumber && o.Number == number));
        }

        return Sorts.Apply(orders, query.Sort)
            .Select(o => new PurchaseOrderListItem(o.Id, o.Number, o.Status, o.SupplierId, o.Supplier!.Name, o.Items.Count,
                o.Items.Sum(i => Math.Round(i.Quantity * i.UnitCost, 2)), o.ExpectedAt, o.CreatedAt))
            .ToPagedAsync(query, ct);
    }

    public async Task<PurchaseOrderDetails> GetAsync(Guid id, CancellationToken ct)
    {
        var order = await db.PurchaseOrders.AsNoTracking().IgnoreQueryFilters()
                        .Include(o => o.Supplier).Include(o => o.Items)
                        .SingleOrDefaultAsync(o => o.Id == id, ct)
                    ?? throw new NotFoundException("Pedido de compra", id);

        var productIds = order.Items.Select(i => i.ProductId).ToList();
        var units = await db.Products.AsNoTracking().IgnoreQueryFilters()
            .Where(p => productIds.Contains(p.Id)).ToDictionaryAsync(p => p.Id, p => p.Unit, ct);

        return new PurchaseOrderDetails(order.Id, order.Number, order.Status, order.SupplierId, order.Supplier!.Name,
            order.Supplier.ContactName, order.Supplier.Phone, order.ExpectedAt, order.Notes, order.Total, order.CreatedAt,
            order.SentAt, order.ReceivedAt, order.CanceledAt,
            order.Items.OrderBy(i => i.Description).Select(i => new PurchaseOrderItemDto(i.ProductId, i.Description,
                units.GetValueOrDefault(i.ProductId, "UN"), i.Quantity, i.UnitCost, i.Total, i.ReceivedQuantity)).ToList());
    }

    public async Task<PurchaseOrderDetails> CreateAsync(PurchaseOrderInput input, CancellationToken ct)
    {
        await EnsureSupplierAsync(input.SupplierId, ct);
        var order = new PurchaseOrder(input.SupplierId, input.ExpectedAt, input.Notes);
        order.SetItems(await BuildItemsAsync(order.Id, input.Items, ct));
        db.PurchaseOrders.Add(order);
        await db.SaveChangesAsync(ct);
        return await GetAsync(order.Id, ct);
    }

    public async Task<PurchaseOrderDetails> UpdateAsync(Guid id, PurchaseOrderInput input, CancellationToken ct)
    {
        var order = await LoadAsync(id, ct);
        if (order.SupplierId != input.SupplierId)
            throw new DomainException("O fornecedor de um pedido não pode ser trocado. Cancele e crie outro pedido.", "supplier_locked");

        var items = await BuildItemsAsync(order.Id, input.Items, ct);
        db.PurchaseOrderItems.RemoveRange(order.Items);
        order.Update(input.ExpectedAt, input.Notes);
        order.SetItems(items);
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<PurchaseOrderDetails> MarkSentAsync(Guid id, CancellationToken ct)
    {
        var order = await LoadAsync(id, ct);
        order.MarkSent(clock.GetUtcNow());
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<PurchaseOrderDetails> CancelAsync(Guid id, CancellationToken ct)
    {
        var order = await LoadAsync(id, ct);
        order.Cancel(clock.GetUtcNow());
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    /// <summary>Goods in stock (weighted average cost) and, optionally, the bill to pay: all or nothing.</summary>
    public async Task<PurchaseOrderDetails> ReceiveAsync(Guid id, ReceivePurchaseOrderRequest request, CancellationToken ct)
    {
        await db.InTransactionAsync(async () =>
        {
            var order = await LoadAsync(id, ct);
            if (request.ExpenseCategoryId is { } categoryId
                && !await db.Categories.AnyAsync(c => c.Id == categoryId && c.Kind == CategoryKind.Expense, ct))
                throw new NotFoundException("Categoria de despesa", categoryId);

            var received = request.Items.ToDictionary(i => i.ProductId, i => (i.Quantity, i.UnitCost));
            order.Receive(received, clock.GetUtcNow());
            await db.SaveChangesAsync(ct);

            foreach (var item in order.Items.Where(i => i.ReceivedQuantity > 0))
                await stock.EntryAsync(item.ProductId,
                    new StockEntryRequest(item.ReceivedQuantity!.Value, item.UnitCost, order.SupplierId, $"Pedido de compra PC-{order.Number:000000}"), ct);

            var total = order.Items.Sum(i => decimal.Round(i.ReceivedQuantity!.Value * i.UnitCost, 2, MidpointRounding.AwayFromZero));
            if (request.ExpenseCategoryId is { } expense && total > 0)
            {
                db.FinancialTransactions.AddRange(FinancialTransaction.CreateInstallments(TransactionType.Payable, expense,
                    $"Pedido de compra PC-{order.Number:000000}", total, request.Installments, request.DueDate!.Value,
                    supplierId: order.SupplierId, isInventoryPurchase: true));
                await db.SaveChangesAsync(ct);
            }
        }, ct);

        return await GetAsync(id, ct);
    }

    public async Task<byte[]> GetPdfAsync(Guid id, CancellationToken ct) =>
        pdf.Generate(new PurchaseOrderDocument(workshop.Value, await GetAsync(id, ct)));

    private async Task<PurchaseOrder> LoadAsync(Guid id, CancellationToken ct) =>
        await db.PurchaseOrders.Include(o => o.Items).SingleOrDefaultAsync(o => o.Id == id, ct)
        ?? throw new NotFoundException("Pedido de compra", id);

    private async Task EnsureSupplierAsync(Guid supplierId, CancellationToken ct)
    {
        if (!await db.Suppliers.AnyAsync(s => s.Id == supplierId, ct)) throw new NotFoundException("Fornecedor", supplierId);
    }

    private async Task<List<PurchaseOrderItem>> BuildItemsAsync(Guid orderId, IReadOnlyList<PurchaseOrderItemInput> items, CancellationToken ct)
    {
        var ids = items.Select(i => i.ProductId).Distinct().ToList();
        var products = await db.Products.AsNoTracking().Where(p => ids.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, p => $"{p.Name} ({p.Sku})", ct);
        var missing = ids.FirstOrDefault(id => !products.ContainsKey(id));
        if (missing != Guid.Empty) throw new NotFoundException("Produto", missing);

        return items.Select(i => new PurchaseOrderItem(orderId, i.ProductId, products[i.ProductId], i.Quantity, i.UnitCost)).ToList();
    }
}
