using Microsoft.AspNetCore.Mvc;
using Oficina.API.Authorization;
using Oficina.Application.Auth;
using Oficina.Application.Common;
using Oficina.Application.WorkOrders;

namespace Oficina.API.Controllers;

[ApiController]
[Route("api/work-orders")]
public sealed class WorkOrdersController(WorkOrderService orders) : ControllerBase
{
    [HttpGet, HasPermission(Permissions.WorkOrders.View)]
    public Task<PagedResult<WorkOrderListItem>> List([FromQuery] WorkOrderQuery query, CancellationToken ct) => orders.ListAsync(query, ct);

    [HttpGet("{id:guid}"), HasPermission(Permissions.WorkOrders.View)]
    public Task<WorkOrderDetails> Get(Guid id, CancellationToken ct) => orders.GetAsync(id, ct);

    [HttpPost, HasPermission(Permissions.WorkOrders.Manage)]
    public async Task<ActionResult<WorkOrderDetails>> Create(CreateWorkOrderRequest request, CancellationToken ct)
    {
        var created = await orders.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:guid}"), HasPermission(Permissions.WorkOrders.Manage)]
    public Task<WorkOrderDetails> Update(Guid id, UpdateWorkOrderRequest request, CancellationToken ct) => orders.UpdateAsync(id, request, ct);

    [HttpPut("{id:guid}/diagnosis"), HasAnyPermission(Permissions.WorkOrders.Manage, Permissions.WorkOrders.Execute)]
    public Task<WorkOrderDetails> Diagnosis(Guid id, DiagnosisRequest request, CancellationToken ct) => orders.SetDiagnosisAsync(id, request, ct);

    [HttpPost("{id:guid}/items"), HasPermission(Permissions.WorkOrders.Manage)]
    public Task<WorkOrderDetails> AddItem(Guid id, AddWorkOrderItemRequest request, CancellationToken ct) => orders.AddItemAsync(id, request, ct);

    [HttpPut("{id:guid}/items/{itemId:guid}"), HasPermission(Permissions.WorkOrders.Manage)]
    public Task<WorkOrderDetails> UpdateItem(Guid id, Guid itemId, UpdateWorkOrderItemRequest request, CancellationToken ct) =>
        orders.UpdateItemAsync(id, itemId, request, ct);

    [HttpDelete("{id:guid}/items/{itemId:guid}"), HasPermission(Permissions.WorkOrders.Manage)]
    public Task<WorkOrderDetails> RemoveItem(Guid id, Guid itemId, CancellationToken ct) => orders.RemoveItemAsync(id, itemId, ct);

    [HttpPost("{id:guid}/items/{itemId:guid}/apply"), HasPermission(Permissions.WorkOrders.Execute)]
    public Task<WorkOrderDetails> ApplyPart(Guid id, Guid itemId, CancellationToken ct) => orders.ApplyPartAsync(id, itemId, ct);

    [HttpPost("{id:guid}/approve"), HasPermission(Permissions.WorkOrders.Approve)]
    public Task<WorkOrderDetails> Approve(Guid id, CancellationToken ct) => orders.ApproveAsync(id, ct);

    [HttpPost("{id:guid}/start"), HasPermission(Permissions.WorkOrders.Execute)]
    public Task<WorkOrderDetails> Start(Guid id, CancellationToken ct) => orders.StartAsync(id, ct);

    [HttpPost("{id:guid}/wait-parts"), HasPermission(Permissions.WorkOrders.Execute)]
    public Task<WorkOrderDetails> WaitParts(Guid id, CancellationToken ct) => orders.WaitForPartsAsync(id, ct);

    [HttpPost("{id:guid}/complete"), HasPermission(Permissions.WorkOrders.Execute)]
    public Task<WorkOrderDetails> Complete(Guid id, CancellationToken ct) => orders.CompleteAsync(id, ct);

    [HttpPost("{id:guid}/deliver"), HasPermission(Permissions.WorkOrders.Manage)]
    public Task<WorkOrderDetails> Deliver(Guid id, CancellationToken ct) => orders.DeliverAsync(id, ct);

    [HttpPost("{id:guid}/cancel"), HasPermission(Permissions.WorkOrders.Cancel)]
    public Task<WorkOrderDetails> Cancel(Guid id, ReasonRequest request, CancellationToken ct) => orders.CancelAsync(id, request, ct);

    [HttpPost("{id:guid}/reopen"), HasPermission(Permissions.WorkOrders.Reopen)]
    public Task<WorkOrderDetails> Reopen(Guid id, ReasonRequest request, CancellationToken ct) => orders.ReopenAsync(id, request, ct);
}

[ApiController]
[Route("api/vehicles/{vehicleId:guid}/history")]
public sealed class VehicleHistoryController(MaintenanceService maintenance) : ControllerBase
{
    [HttpGet, HasPermission(Permissions.Vehicles.View)]
    public Task<IReadOnlyList<MaintenanceRecordDto>> List(Guid vehicleId, CancellationToken ct) => maintenance.ListAsync(vehicleId, ct);

    [HttpPost, HasPermission(Permissions.Vehicles.Manage)]
    public async Task<ActionResult<MaintenanceRecordDto>> Add(Guid vehicleId, MaintenanceRecordRequest request, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await maintenance.AddAsync(vehicleId, request, ct));
}
