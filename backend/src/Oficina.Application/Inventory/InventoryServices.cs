using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Oficina.Application.Common;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;
using Oficina.Application.Common.Observability;
using Oficina.Domain.Catalog;
using Oficina.Domain.Common;
using Oficina.Domain.Inventory;

namespace Oficina.Application.Inventory;

public sealed record ProductInput(
    string Sku, string Name, string? Description, Guid CategoryId, string? Brand, Guid? SupplierId, string Unit,
    decimal CostPrice, decimal SalePrice, decimal MinimumStock, bool IsActive,
    /// <summary>Only used on creation; generates the first stock entry.</summary>
    decimal InitialQuantity = 0);

public sealed record ProductDto(
    Guid Id, string Sku, string Name, string? Description, Guid CategoryId, string CategoryName, string? Brand,
    Guid? SupplierId, string? SupplierName, string Unit, decimal QuantityOnHand, decimal MinimumStock,
    decimal CostPrice, decimal SalePrice, bool IsActive, bool IsLowStock);

public sealed record ProductQuery : PageQuery
{
    public Guid? CategoryId { get; init; }
    public bool? LowStock { get; init; }
    public bool? IsActive { get; init; }
}

public sealed record StockEntryRequest(decimal Quantity, decimal UnitCost, Guid? SupplierId, string? Reason);
public sealed record StockExitRequest(decimal Quantity, string Reason);
public sealed record StockAdjustRequest(decimal NewQuantity, string Reason);

public sealed record StockMovementDto(
    Guid Id, Guid ProductId, string ProductSku, string ProductName, string Unit, StockMovementType Type, decimal Quantity,
    decimal BalanceAfter, decimal UnitCost, string Reason, string? UserName, Guid? WorkOrderItemId, DateTimeOffset CreatedAt);

public sealed record StockMovementQuery : PageQuery
{
    public Guid? ProductId { get; init; }
    public StockMovementType? Type { get; init; }
    public DateOnly? From { get; init; }
    public DateOnly? To { get; init; }
}

public sealed class ProductInputValidator : AbstractValidator<ProductInput>
{
    public ProductInputValidator()
    {
        RuleFor(x => x.Sku).RequiredText("o código/SKU", 40);
        RuleFor(x => x.Name).RequiredText("o nome", 150);
        RuleFor(x => x.Description).OptionalText(1000);
        RuleFor(x => x.CategoryId).NotEmpty().WithMessage("Selecione a categoria.");
        RuleFor(x => x.Brand).OptionalText(80);
        RuleFor(x => x.Unit).Must(u => Product.Units.Contains(u)).WithMessage("Unidade de medida inválida.");
        RuleFor(x => x.CostPrice).Money("O preço de custo");
        RuleFor(x => x.SalePrice).Money("O preço de venda");
        RuleFor(x => x.MinimumStock).GreaterThanOrEqualTo(0).WithMessage("O estoque mínimo não pode ser negativo.");
        RuleFor(x => x.InitialQuantity).GreaterThanOrEqualTo(0).WithMessage("A quantidade inicial não pode ser negativa.");
    }
}

public sealed class StockEntryRequestValidator : AbstractValidator<StockEntryRequest>
{
    public StockEntryRequestValidator()
    {
        RuleFor(x => x.Quantity).GreaterThan(0).WithMessage("Informe uma quantidade maior que zero.")
            .PrecisionScale(18, 3, true).WithMessage("Use no máximo 3 casas decimais.");
        RuleFor(x => x.UnitCost).Money("O custo unitário");
        RuleFor(x => x.Reason).OptionalText(250);
    }
}

public sealed class StockExitRequestValidator : AbstractValidator<StockExitRequest>
{
    public StockExitRequestValidator()
    {
        RuleFor(x => x.Quantity).GreaterThan(0).WithMessage("Informe uma quantidade maior que zero.")
            .PrecisionScale(18, 3, true).WithMessage("Use no máximo 3 casas decimais.");
        RuleFor(x => x.Reason).RequiredText("o motivo", 250);
    }
}

public sealed class StockAdjustRequestValidator : AbstractValidator<StockAdjustRequest>
{
    public StockAdjustRequestValidator()
    {
        RuleFor(x => x.NewQuantity).GreaterThanOrEqualTo(0).WithMessage("A quantidade não pode ser negativa.")
            .PrecisionScale(18, 3, true).WithMessage("Use no máximo 3 casas decimais.");
        RuleFor(x => x.Reason).RequiredText("o motivo", 250);
    }
}

/// <summary>
/// The only place where stock quantities change. Each change is one atomic conditional UPDATE plus one
/// movement row in the same transaction: PostgreSQL serializes concurrent updates of the same product
/// and re-checks the condition, so the balance cannot go negative.
/// </summary>
public sealed class StockService(IAppDbContext db, ICurrentUser currentUser, TimeProvider clock)
{
    public Task<StockMovementDto> EntryAsync(Guid productId, StockEntryRequest request, CancellationToken ct) =>
        db.InTransactionAsync(async () =>
        {
            if (request.SupplierId is { } supplierId && !await db.Suppliers.AnyAsync(s => s.Id == supplierId, ct))
                throw new NotFoundException("Fornecedor", supplierId);

            var (quantity, cost) = (request.Quantity, decimal.Round(request.UnitCost, 2));
            var (now, user) = (clock.GetUtcNow(), currentUser.UserId);

            var affected = await db.Products.Where(p => p.Id == productId).ExecuteUpdateAsync(s => s
                .SetProperty(p => p.CostPrice, p => Math.Round((p.QuantityOnHand * p.CostPrice + quantity * cost) / (p.QuantityOnHand + quantity), 2))
                .SetProperty(p => p.QuantityOnHand, p => p.QuantityOnHand + quantity)
                .SetProperty(p => p.UpdatedAt, now)
                .SetProperty(p => p.UpdatedBy, user), ct);
            if (affected == 0) throw new NotFoundException("Produto", productId);

            var reason = string.IsNullOrWhiteSpace(request.Reason) ? "Entrada de mercadoria" : request.Reason;
            return await RecordAsync(productId, StockMovementType.Entry, quantity, cost, reason, null, request.SupplierId, ct);
        }, ct);

    public Task<StockMovementDto> ExitAsync(Guid productId, StockExitRequest request, CancellationToken ct) =>
        db.InTransactionAsync(async () =>
        {
            await DecreaseAsync(productId, request.Quantity, ct);
            return await RecordAsync(productId, StockMovementType.Exit, -request.Quantity, null, request.Reason, null, null, ct);
        }, ct);

    public Task<StockMovementDto> AdjustAsync(Guid productId, StockAdjustRequest request, CancellationToken ct) =>
        db.InTransactionAsync(async () =>
        {
            // Row lock: the difference must be computed against a balance nobody else can change meanwhile.
            var rows = await db.Database.SqlQuery<decimal>(
                    $"SELECT quantity_on_hand AS \"Value\" FROM products WHERE id = {productId} AND is_deleted = false FOR UPDATE")
                .ToListAsync(ct);
            if (rows.Count == 0) throw new NotFoundException("Produto", productId);

            var difference = request.NewQuantity - rows[0];
            if (difference == 0)
                throw new DomainException("A quantidade informada é igual ao saldo atual.", "no_stock_change");

            var (target, now, user) = (request.NewQuantity, clock.GetUtcNow(), currentUser.UserId);
            await db.Products.Where(p => p.Id == productId).ExecuteUpdateAsync(s => s
                .SetProperty(p => p.QuantityOnHand, target)
                .SetProperty(p => p.UpdatedAt, now)
                .SetProperty(p => p.UpdatedBy, user), ct);

            return await RecordAsync(productId, StockMovementType.Adjustment, difference, null, request.Reason, null, null, ct);
        }, ct);

    /// <summary>
    /// Takes a part applied in a work order out of stock. The unique index on (work_order_item_id, type)
    /// makes a repeated call fail instead of deducting twice.
    /// </summary>
    public Task<StockMovementDto> DeductForWorkOrderItemAsync(Guid productId, decimal quantity, Guid workOrderItemId, string reason, CancellationToken ct) =>
        db.InTransactionAsync(async () =>
        {
            await DecreaseAsync(productId, quantity, ct);
            return await RecordAsync(productId, StockMovementType.WorkOrderExit, -quantity, null, reason, workOrderItemId, null, ct);
        }, ct);

    /// <summary>Returns to stock a part previously deducted for a work order item.</summary>
    public Task<StockMovementDto> ReturnFromWorkOrderItemAsync(Guid productId, decimal quantity, Guid workOrderItemId, string reason, CancellationToken ct) =>
        db.InTransactionAsync(async () =>
        {
            var (now, user) = (clock.GetUtcNow(), currentUser.UserId);
            // IgnoreQueryFilters: a part may be returned even if the product was removed from the catalog meanwhile.
            await db.Products.IgnoreQueryFilters().Where(p => p.Id == productId).ExecuteUpdateAsync(s => s
                .SetProperty(p => p.QuantityOnHand, p => p.QuantityOnHand + quantity)
                .SetProperty(p => p.UpdatedAt, now)
                .SetProperty(p => p.UpdatedBy, user), ct);
            return await RecordAsync(productId, StockMovementType.WorkOrderReturn, quantity, null, reason, workOrderItemId, null, ct);
        }, ct);

    public Task<PagedResult<StockMovementDto>> ListMovementsAsync(StockMovementQuery query, CancellationToken ct)
    {
        var movements = db.StockMovements.AsNoTracking().IgnoreQueryFilters();
        if (query.ProductId is { } productId) movements = movements.Where(m => m.ProductId == productId);
        if (query.Type is { } type) movements = movements.Where(m => m.Type == type);
        if (query.From is { } from)
        {
            var start = BusinessCalendar.StartOfDay(from);
            movements = movements.Where(m => m.CreatedAt >= start);
        }
        if (query.To is { } to)
        {
            var end = BusinessCalendar.StartOfDay(to.AddDays(1));
            movements = movements.Where(m => m.CreatedAt < end);
        }
        if (query.Like is { } like)
            movements = movements.Where(m => EF.Functions.ILike(m.Product!.Name, like) || EF.Functions.ILike(m.Product!.Sku, like));

        return movements
            .OrderByDescending(m => m.CreatedAt).ThenByDescending(m => m.Id)
            .Select(m => new StockMovementDto(m.Id, m.ProductId, m.Product!.Sku, m.Product.Name, m.Product.Unit, m.Type, m.Quantity,
                m.BalanceAfter, m.UnitCost, m.Reason, m.UserName, m.WorkOrderItemId, m.CreatedAt))
            .ToPagedAsync(query, ct);
    }

    private async Task DecreaseAsync(Guid productId, decimal quantity, CancellationToken ct)
    {
        var (now, user) = (clock.GetUtcNow(), currentUser.UserId);
        var affected = await db.Products
            .Where(p => p.Id == productId && p.QuantityOnHand >= quantity)
            .ExecuteUpdateAsync(s => s
                .SetProperty(p => p.QuantityOnHand, p => p.QuantityOnHand - quantity)
                .SetProperty(p => p.UpdatedAt, now)
                .SetProperty(p => p.UpdatedBy, user), ct);
        if (affected > 0) return;

        var product = await db.Products.AsNoTracking()
                          .Where(p => p.Id == productId)
                          .Select(p => new { p.Name, p.QuantityOnHand, p.Unit })
                          .SingleOrDefaultAsync(ct)
                      ?? throw new NotFoundException("Produto", productId);

        OficinaTelemetry.InsufficientStock.Add(1);
        throw new DomainException(
            $"Estoque insuficiente de {product.Name}: disponível {product.QuantityOnHand:0.###} {product.Unit}, necessário {quantity:0.###} {product.Unit}.",
            "insufficient_stock");
    }

    private async Task<StockMovementDto> RecordAsync(Guid productId, StockMovementType type, decimal quantity, decimal? unitCost,
        string reason, Guid? workOrderItemId, Guid? supplierId, CancellationToken ct)
    {
        var product = await db.Products.AsNoTracking().IgnoreQueryFilters()
            .Where(p => p.Id == productId)
            .Select(p => new { p.Sku, p.Name, p.Unit, p.QuantityOnHand, p.CostPrice })
            .SingleAsync(ct);

        var movement = new StockMovement(productId, type, quantity, product.QuantityOnHand, unitCost ?? product.CostPrice, reason,
            workOrderItemId, supplierId, currentUser.UserId, currentUser.Name);
        db.StockMovements.Add(movement);
        await db.SaveChangesAsync(ct);

        OficinaTelemetry.StockMovements.Add(1, new KeyValuePair<string, object?>("type", type.ToString()));
        return new StockMovementDto(movement.Id, productId, product.Sku, product.Name, product.Unit, type, quantity,
            movement.BalanceAfter, movement.UnitCost, movement.Reason, movement.UserName, workOrderItemId, movement.CreatedAt);
    }
}

public sealed class ProductService(IAppDbContext db, StockService stock)
{
    private static readonly SortColumns<Product> Sorts = new("name",
        ("name", p => p.Name),
        ("category", p => p.Category!.Name),
        ("quantity", p => p.QuantityOnHand),
        ("minimum", p => p.MinimumStock),
        ("cost", p => p.CostPrice),
        ("price", p => p.SalePrice));

    public Task<PagedResult<ProductDto>> ListAsync(ProductQuery query, CancellationToken ct)
    {
        var products = db.Products.AsNoTracking();
        if (query.CategoryId is { } categoryId) products = products.Where(p => p.CategoryId == categoryId);
        if (query.IsActive is { } active) products = products.Where(p => p.IsActive == active);
        if (query.LowStock == true) products = products.Where(p => p.IsActive && p.QuantityOnHand <= p.MinimumStock);
        if (query.Like is { } like)
            products = products.Where(p => EF.Functions.ILike(p.Name, like) || EF.Functions.ILike(p.Sku, like)
                                           || (p.Brand != null && EF.Functions.ILike(p.Brand, like)));

        return Sorts.Apply(products, query.Sort)
            .Select(p => new ProductDto(p.Id, p.Sku, p.Name, p.Description, p.CategoryId, p.Category!.Name, p.Brand, p.SupplierId,
                p.Supplier != null ? p.Supplier.Name : null, p.Unit, p.QuantityOnHand, p.MinimumStock, p.CostPrice, p.SalePrice,
                p.IsActive, p.QuantityOnHand <= p.MinimumStock))
            .ToPagedAsync(query, ct);
    }

    public async Task<ProductDto> GetAsync(Guid id, CancellationToken ct) =>
        await db.Products.AsNoTracking().Where(p => p.Id == id)
            .Select(p => new ProductDto(p.Id, p.Sku, p.Name, p.Description, p.CategoryId, p.Category!.Name, p.Brand, p.SupplierId,
                p.Supplier != null ? p.Supplier.Name : null, p.Unit, p.QuantityOnHand, p.MinimumStock, p.CostPrice, p.SalePrice,
                p.IsActive, p.QuantityOnHand <= p.MinimumStock))
            .SingleOrDefaultAsync(ct)
        ?? throw new NotFoundException("Produto", id);

    public async Task<ProductDto> CreateAsync(ProductInput input, CancellationToken ct)
    {
        await ValidateReferencesAsync(input, null, ct);

        var id = await db.InTransactionAsync(async () =>
        {
            var product = new Product(input.Sku, input.Name, input.CategoryId, input.Unit, input.CostPrice, input.SalePrice, input.MinimumStock);
            Apply(product, input);
            db.Products.Add(product);
            await db.SaveChangesAsync(ct);

            if (input.InitialQuantity > 0)
                await stock.EntryAsync(product.Id, new StockEntryRequest(input.InitialQuantity, input.CostPrice, input.SupplierId, "Estoque inicial"), ct);
            return product.Id;
        }, ct);

        return await GetAsync(id, ct);
    }

    public async Task<ProductDto> UpdateAsync(Guid id, ProductInput input, CancellationToken ct)
    {
        var product = await db.Products.SingleOrDefaultAsync(p => p.Id == id, ct) ?? throw new NotFoundException("Produto", id);
        await ValidateReferencesAsync(input, id, ct);
        Apply(product, input);
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var product = await db.Products.SingleOrDefaultAsync(p => p.Id == id, ct) ?? throw new NotFoundException("Produto", id);
        if (product.QuantityOnHand > 0)
            throw new DomainException("Este produto ainda tem saldo em estoque. Zere o saldo antes de excluir ou marque-o como inativo.", "product_has_stock");
        db.Products.Remove(product);
        await db.SaveChangesAsync(ct);
    }

    private static void Apply(Product p, ProductInput i) =>
        p.Update(i.Sku, i.Name, i.Description, i.CategoryId, i.Brand, i.SupplierId, i.Unit, i.CostPrice, i.SalePrice, i.MinimumStock, i.IsActive);

    private async Task ValidateReferencesAsync(ProductInput input, Guid? exceptId, CancellationToken ct)
    {
        if (!await db.Categories.AnyAsync(c => c.Id == input.CategoryId && c.Kind == CategoryKind.Product, ct))
            throw new NotFoundException("Categoria de produto", input.CategoryId);
        if (input.SupplierId is { } supplierId && !await db.Suppliers.AnyAsync(s => s.Id == supplierId, ct))
            throw new NotFoundException("Fornecedor", supplierId);

        var sku = input.Sku.Trim().ToUpperInvariant();
        if (await db.Products.AnyAsync(p => p.Sku == sku && p.Id != exceptId, ct))
            throw new ConflictException("Já existe um produto com este código/SKU.");
    }
}
