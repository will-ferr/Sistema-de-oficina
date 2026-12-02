using Microsoft.EntityFrameworkCore;
using Oficina.Application.Common;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;
using Oficina.Application.Common.Observability;
using Oficina.Application.Inventory;
using Oficina.Domain.Common;
using Oficina.Domain.WorkOrders;

namespace Oficina.Application.WorkOrders;

/// <summary>
/// Use cases of the work order. Business rules are in the <see cref="WorkOrder"/> aggregate; this class
/// loads data, coordinates stock in a single transaction and maps results.
/// Queries ignore soft-delete filters on purpose: an old order must keep showing a customer removed later.
/// </summary>
public sealed class WorkOrderService(IAppDbContext db, StockService stock, ICurrentUser currentUser, TimeProvider clock)
{
    private WorkOrderActor Actor => new(currentUser.UserId, currentUser.Name, clock.GetUtcNow());

    private static readonly SortColumns<WorkOrder> Sorts = new("-number",
        ("number", o => o.Number),
        ("customer", o => o.Customer!.Name),
        ("vehicle", o => o.Vehicle!.Plate),
        ("status", o => o.Status),
        ("createdAt", o => o.CreatedAt),
        ("expectedDeliveryAt", o => o.ExpectedDeliveryAt),
        ("total", o => o.Total));

    public Task<PagedResult<WorkOrderListItem>> ListAsync(WorkOrderQuery query, CancellationToken ct)
    {
        var orders = db.WorkOrders.AsNoTracking().IgnoreQueryFilters();
        if (query.Status is { } status) orders = orders.Where(o => o.Status == status);
        if (query.CustomerId is { } customerId) orders = orders.Where(o => o.CustomerId == customerId);
        if (query.VehicleId is { } vehicleId) orders = orders.Where(o => o.VehicleId == vehicleId);
        if (query.OpenOnly == true)
            orders = orders.Where(o => o.Status != WorkOrderStatus.Delivered && o.Status != WorkOrderStatus.Canceled);
        if (query.Like is { } like)
        {
            var plate = LicensePlate.Normalize(query.Search);
            var hasNumber = int.TryParse(query.SearchDigits, out var number);
            orders = orders.Where(o =>
                EF.Functions.ILike(o.Customer!.Name, like)
                || (plate.Length >= 3 && o.Vehicle!.Plate.Contains(plate))
                || (hasNumber && o.Number == number));
        }

        return Sorts.Apply(orders, query.Sort)
            .Select(o => new WorkOrderListItem(o.Id, o.Number, o.Status, o.CustomerId, o.Customer!.Name, o.VehicleId,
                o.Vehicle!.Plate, o.Vehicle.Brand, o.Vehicle.Model, o.Total, o.ExpectedDeliveryAt, o.CreatedAt))
            .ToPagedAsync(query, ct);
    }

    public async Task<WorkOrderDetails> GetAsync(Guid id, CancellationToken ct)
    {
        var o = await db.WorkOrders.AsNoTracking().IgnoreQueryFilters()
                    .Include(x => x.Customer).Include(x => x.Vehicle)
                    .Include(x => x.Items).Include(x => x.History)
                    .AsSplitQuery()
                    .SingleOrDefaultAsync(x => x.Id == id, ct)
                ?? throw new NotFoundException("Ordem de serviço", id);

        var mechanicIds = o.Items.Where(i => i.MechanicId != null).Select(i => i.MechanicId!.Value).Distinct().ToList();
        var mechanics = await db.Employees.AsNoTracking().IgnoreQueryFilters()
            .Where(e => mechanicIds.Contains(e.Id)).ToDictionaryAsync(e => e.Id, e => e.Name, ct);

        var productIds = o.Items.Where(i => i.ProductId != null).Select(i => i.ProductId!.Value).Distinct().ToList();
        var products = await db.Products.AsNoTracking().IgnoreQueryFilters()
            .Where(p => productIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, p => new { p.Unit, p.QuantityOnHand }, ct);

        var items = o.Items.OrderBy(i => i.CreatedAt).ThenBy(i => i.Id).Select(i => new WorkOrderItemDto(
            i.Id, i.Type, i.ServiceOfferingId, i.ProductId, i.MechanicId,
            i.MechanicId is { } m ? mechanics.GetValueOrDefault(m) : null,
            i.Description, i.Quantity, i.ProductId is { } unitOf ? products.GetValueOrDefault(unitOf)?.Unit : null,
            i.UnitPrice, i.Discount, i.Total, i.StockStatus,
            i.ProductId is { } stockOf ? products.GetValueOrDefault(stockOf)?.QuantityOnHand : null)).ToList();

        var history = o.History.OrderByDescending(h => h.Sequence).Select(h => new WorkOrderHistoryDto(
            h.Id, h.Type, h.Description, h.FromStatus, h.ToStatus, h.UserName, h.CreatedAt)).ToList();

        return new WorkOrderDetails(o.Id, o.Number, o.Status, o.CustomerId, o.Customer!.Name, o.Customer.Phone, o.Customer.WhatsApp, o.VehicleId,
            o.Vehicle!.Plate, o.Vehicle.Brand, o.Vehicle.Model, o.Vehicle.ModelYear, o.Vehicle.Type, o.EntryMileage, o.ReportedProblem,
            o.Diagnosis, o.ExpectedDeliveryAt, o.InternalNotes, o.Subtotal, o.Discount, o.Total, o.ApprovedTotal, o.CreatedAt,
            o.ApprovedAt, o.StartedAt, o.CompletedAt, o.DeliveredAt, o.CanceledAt, o.CancelReason, o.InvoicedAt,
            o.QuoteExpiresAt, o.CustomerRespondedAt, o.CustomerRejectionReason, items, history);
    }

    public async Task<WorkOrderDetails> CreateAsync(CreateWorkOrderRequest request, CancellationToken ct)
    {
        var vehicle = await db.Vehicles.SingleOrDefaultAsync(v => v.Id == request.VehicleId, ct)
                      ?? throw new NotFoundException("Veículo", request.VehicleId);
        if (!await db.Customers.AnyAsync(c => c.Id == request.CustomerId, ct))
            throw new NotFoundException("Cliente", request.CustomerId);
        if (vehicle.CustomerId != request.CustomerId)
            throw new DomainException("Este veículo não pertence ao cliente selecionado.", "vehicle_customer_mismatch");
        if (request.EntryMileage < vehicle.CurrentMileage)
            throw new DomainException(
                $"A quilometragem de entrada é menor que a última registrada ({vehicle.CurrentMileage:N0} km).", "mileage_decrease");

        var order = new WorkOrder(request.CustomerId, request.VehicleId, request.EntryMileage, request.ReportedProblem,
            request.ExpectedDeliveryAt, request.InternalNotes, Actor);
        vehicle.RegisterMileage(request.EntryMileage);

        db.WorkOrders.Add(order);
        await db.SaveChangesAsync(ct);
        OficinaTelemetry.WorkOrdersOpened.Add(1);
        return await GetAsync(order.Id, ct);
    }

    public Task<WorkOrderDetails> UpdateAsync(Guid id, UpdateWorkOrderRequest r, CancellationToken ct) =>
        MutateAsync(id, o => o.UpdateDetails(r.ReportedProblem, r.ExpectedDeliveryAt, r.InternalNotes, r.Discount, Actor), ct);

    public Task<WorkOrderDetails> SetDiagnosisAsync(Guid id, DiagnosisRequest r, CancellationToken ct) =>
        MutateAsync(id, o => o.SetDiagnosis(r.Diagnosis, Actor), ct);

    public async Task<WorkOrderDetails> AddItemAsync(Guid id, AddWorkOrderItemRequest r, CancellationToken ct)
    {
        var order = await LoadAsync(id, ct);
        await EnsureMechanicAsync(r.MechanicId, ct);
        order.AddItem(await BuildItemAsync(order, r, ct), Actor);
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<WorkOrderDetails> UpdateItemAsync(Guid id, Guid itemId, UpdateWorkOrderItemRequest r, CancellationToken ct)
    {
        var order = await LoadAsync(id, ct);
        await EnsureMechanicAsync(r.MechanicId, ct);
        order.UpdateItem(itemId, r.Description, r.Quantity, r.UnitPrice, r.Discount, r.MechanicId, Actor);
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    /// <summary>Removing a part that was already applied puts it back in stock.</summary>
    public async Task<WorkOrderDetails> RemoveItemAsync(Guid id, Guid itemId, CancellationToken ct)
    {
        await db.InTransactionAsync(async () =>
        {
            var order = await LoadAsync(id, ct);
            order.EnsureItemsCanBeChanged();
            var item = order.FindItem(itemId);
            if (item.StockStatus == ItemStockStatus.Applied)
                await ReturnPartAsync(order, item, "Item removido da OS", ct);

            order.RemoveItem(itemId, Actor);
            await db.SaveChangesAsync(ct);
        }, ct);
        return await GetAsync(id, ct);
    }

    public async Task<WorkOrderDetails> ApplyPartAsync(Guid id, Guid itemId, CancellationToken ct)
    {
        await db.InTransactionAsync(async () =>
        {
            var order = await LoadAsync(id, ct);
            await ApplyPartAsync(order, itemId, ct);
            await db.SaveChangesAsync(ct);
        }, ct);
        return await GetAsync(id, ct);
    }

    public Task<WorkOrderDetails> ApproveAsync(Guid id, CancellationToken ct) => TransitionAsync(id, o => o.Approve(Actor), ct);
    public Task<WorkOrderDetails> StartAsync(Guid id, CancellationToken ct) => TransitionAsync(id, o => o.Start(Actor), ct);
    public Task<WorkOrderDetails> WaitForPartsAsync(Guid id, CancellationToken ct) => TransitionAsync(id, o => o.WaitForParts(Actor), ct);
    public Task<WorkOrderDetails> ReopenAsync(Guid id, ReasonRequest r, CancellationToken ct) => TransitionAsync(id, o => o.Reopen(r.Reason, Actor), ct);

    /// <summary>Concluding means every part on the order was used: pending parts are deducted now, all or nothing.</summary>
    public async Task<WorkOrderDetails> CompleteAsync(Guid id, CancellationToken ct)
    {
        await db.InTransactionAsync(async () =>
        {
            var order = await LoadAsync(id, ct);
            if (order.Status != WorkOrderStatus.InProgress)
                throw new DomainException("Somente ordens de serviço em execução podem ser concluídas.", "invalid_status_transition");

            foreach (var item in order.Items.Where(i => i.StockStatus == ItemStockStatus.Pending).ToList())
                await ApplyPartAsync(order, item.Id, ct);

            order.Complete(Actor);
            await db.SaveChangesAsync(ct);
            CountTransition(order);
        }, ct);
        return await GetAsync(id, ct);
    }

    /// <summary>Delivery closes the order and writes the line of the vehicle's maintenance history.</summary>
    public async Task<WorkOrderDetails> DeliverAsync(Guid id, CancellationToken ct)
    {
        var order = await LoadAsync(id, ct);
        order.Deliver(Actor);

        var summary = string.Join("; ", order.Items.Select(i => i.Description));
        db.MaintenanceRecords.Add(new MaintenanceRecord(order.VehicleId, order.Id, BusinessCalendar.Today(clock), order.EntryMileage,
            summary.Length > 1000 ? summary[..1000] : summary));

        await db.SaveChangesAsync(ct);
        CountTransition(order);
        return await GetAsync(id, ct);
    }

    /// <summary>Canceling returns every applied part to stock in the same transaction.</summary>
    public async Task<WorkOrderDetails> CancelAsync(Guid id, ReasonRequest r, CancellationToken ct)
    {
        await db.InTransactionAsync(async () =>
        {
            var order = await LoadAsync(id, ct);
            order.Cancel(r.Reason, Actor);

            foreach (var item in order.Items.Where(i => i.StockStatus == ItemStockStatus.Applied).ToList())
            {
                await ReturnPartAsync(order, item, "Cancelamento da OS", ct);
                item.MarkReturned();
            }

            await db.SaveChangesAsync(ct);
            CountTransition(order);
        }, ct);
        return await GetAsync(id, ct);
    }

    private async Task ApplyPartAsync(WorkOrder order, Guid itemId, CancellationToken ct)
    {
        var item = order.ApplyPart(itemId, Actor);
        await stock.DeductForWorkOrderItemAsync(item.ProductId!.Value, item.Quantity, item.Id, $"Aplicação na OS-{order.Number:000000}", ct);
    }

    private Task ReturnPartAsync(WorkOrder order, WorkOrderItem item, string reason, CancellationToken ct) =>
        stock.ReturnFromWorkOrderItemAsync(item.ProductId!.Value, item.Quantity, item.Id, $"{reason} {order.Number}", ct);

    private async Task<WorkOrderItem> BuildItemAsync(WorkOrder order, AddWorkOrderItemRequest r, CancellationToken ct)
    {
        switch (r.Type)
        {
            case WorkOrderItemType.Service:
                var service = await db.ServiceOfferings.AsNoTracking().SingleOrDefaultAsync(s => s.Id == r.ServiceOfferingId, ct)
                              ?? throw new NotFoundException("Serviço", r.ServiceOfferingId!);
                if (!service.IsActive) throw new DomainException($"O serviço \"{service.Name}\" está inativo.", "service_inactive");

                var vehicleType = await db.Vehicles.AsNoTracking().IgnoreQueryFilters()
                    .Where(v => v.Id == order.VehicleId).Select(v => v.Type).SingleAsync(ct);
                if (!service.AppliesTo(vehicleType))
                    throw new DomainException($"O serviço \"{service.Name}\" não se aplica a este tipo de veículo.", "service_not_applicable");

                return WorkOrderItem.ForService(order.Id, service.Id, r.Description ?? service.Name, r.Quantity,
                    r.UnitPrice ?? service.DefaultPrice, r.Discount, r.MechanicId);

            case WorkOrderItemType.Product:
                var product = await db.Products.AsNoTracking().SingleOrDefaultAsync(p => p.Id == r.ProductId, ct)
                              ?? throw new NotFoundException("Produto", r.ProductId!);
                if (!product.IsActive) throw new DomainException($"O produto \"{product.Name}\" está inativo.", "product_inactive");

                return WorkOrderItem.ForProduct(order.Id, product.Id, r.Description ?? product.Name, r.Quantity,
                    r.UnitPrice ?? product.SalePrice, r.Discount, product.CostPrice);

            default:
                return WorkOrderItem.ForLabor(order.Id, r.Description!, r.Quantity, r.UnitPrice!.Value, r.Discount, r.MechanicId);
        }
    }

    private async Task EnsureMechanicAsync(Guid? mechanicId, CancellationToken ct)
    {
        if (mechanicId is not { } id) return;
        var employee = await db.Employees.AsNoTracking().SingleOrDefaultAsync(e => e.Id == id, ct)
                       ?? throw new NotFoundException("Funcionário", id);
        if (!employee.CanBeAssigned)
            throw new DomainException($"{employee.Name} não está ativo e não pode ser vinculado à ordem de serviço.", "employee_inactive");
    }

    private async Task<WorkOrder> LoadAsync(Guid id, CancellationToken ct) =>
        await db.WorkOrders.IgnoreQueryFilters()
            .Include(o => o.Items).Include(o => o.History)
            .AsSplitQuery()
            .SingleOrDefaultAsync(o => o.Id == id, ct)
        ?? throw new NotFoundException("Ordem de serviço", id);

    private async Task<WorkOrderDetails> MutateAsync(Guid id, Action<WorkOrder> change, CancellationToken ct)
    {
        var order = await LoadAsync(id, ct);
        change(order);
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    private async Task<WorkOrderDetails> TransitionAsync(Guid id, Action<WorkOrder> change, CancellationToken ct)
    {
        var order = await LoadAsync(id, ct);
        change(order);
        await db.SaveChangesAsync(ct);
        CountTransition(order);
        return await GetAsync(id, ct);
    }

    private static void CountTransition(WorkOrder order) =>
        OficinaTelemetry.WorkOrderTransitions.Add(1, new KeyValuePair<string, object?>("status", order.Status.ToString()));
}

public sealed class MaintenanceService(IAppDbContext db)
{
    public async Task<IReadOnlyList<MaintenanceRecordDto>> ListAsync(Guid vehicleId, CancellationToken ct)
    {
        if (!await db.Vehicles.IgnoreQueryFilters().AnyAsync(v => v.Id == vehicleId, ct))
            throw new NotFoundException("Veículo", vehicleId);

        return await db.MaintenanceRecords.AsNoTracking().IgnoreQueryFilters()
            .Where(m => m.VehicleId == vehicleId)
            .OrderByDescending(m => m.Date).ThenByDescending(m => m.Mileage)
            .Select(m => new MaintenanceRecordDto(m.Id, m.Date, m.Mileage, m.Summary, m.WorkOrderId,
                m.WorkOrder != null ? m.WorkOrder.Number : null, m.WorkOrder != null ? m.WorkOrder.Total : null))
            .ToListAsync(ct);
    }

    /// <summary>Registers a maintenance done outside this workshop.</summary>
    public async Task<MaintenanceRecordDto> AddAsync(Guid vehicleId, MaintenanceRecordRequest request, CancellationToken ct)
    {
        var vehicle = await db.Vehicles.SingleOrDefaultAsync(v => v.Id == vehicleId, ct) ?? throw new NotFoundException("Veículo", vehicleId);
        var record = new MaintenanceRecord(vehicleId, null, request.Date, request.Mileage, request.Summary);
        vehicle.RegisterMileage(request.Mileage);
        db.MaintenanceRecords.Add(record);
        await db.SaveChangesAsync(ct);
        return new MaintenanceRecordDto(record.Id, record.Date, record.Mileage, record.Summary, null, null, null);
    }
}
