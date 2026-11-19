using Microsoft.AspNetCore.Mvc;
using Oficina.API.Authorization;
using Oficina.Application.Auth;
using Oficina.Application.Common;
using Oficina.Application.Inventory;

namespace Oficina.API.Controllers;

[ApiController]
[Route("api/purchase-orders")]
public sealed class PurchaseOrdersController(PurchaseOrderService orders) : ControllerBase
{
    [HttpGet, HasPermission(Permissions.Stock.View)]
    public Task<PagedResult<PurchaseOrderListItem>> List([FromQuery] PurchaseOrderQuery query, CancellationToken ct) => orders.ListAsync(query, ct);

    [HttpGet("suggestions"), HasPermission(Permissions.Stock.View)]
    public Task<IReadOnlyList<PurchaseSuggestion>> Suggestions([FromQuery] Guid? supplierId, CancellationToken ct) => orders.SuggestAsync(supplierId, ct);

    [HttpGet("{id:guid}"), HasPermission(Permissions.Stock.View)]
    public Task<PurchaseOrderDetails> Get(Guid id, CancellationToken ct) => orders.GetAsync(id, ct);

    [HttpGet("{id:guid}/pdf"), HasPermission(Permissions.Stock.View)]
    public async Task<IActionResult> Pdf(Guid id, CancellationToken ct) =>
        File(await orders.GetPdfAsync(id, ct), "application/pdf", "pedido-de-compra.pdf");

    [HttpPost, HasPermission(Permissions.Stock.Manage)]
    public async Task<ActionResult<PurchaseOrderDetails>> Create(PurchaseOrderInput input, CancellationToken ct)
    {
        var created = await orders.CreateAsync(input, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:guid}"), HasPermission(Permissions.Stock.Manage)]
    public Task<PurchaseOrderDetails> Update(Guid id, PurchaseOrderInput input, CancellationToken ct) => orders.UpdateAsync(id, input, ct);

    [HttpPost("{id:guid}/send"), HasPermission(Permissions.Stock.Manage)]
    public Task<PurchaseOrderDetails> Send(Guid id, CancellationToken ct) => orders.MarkSentAsync(id, ct);

    [HttpPost("{id:guid}/receive"), HasPermission(Permissions.Stock.Manage)]
    public Task<PurchaseOrderDetails> Receive(Guid id, ReceivePurchaseOrderRequest request, CancellationToken ct) => orders.ReceiveAsync(id, request, ct);

    [HttpPost("{id:guid}/cancel"), HasPermission(Permissions.Stock.Manage)]
    public Task<PurchaseOrderDetails> Cancel(Guid id, CancellationToken ct) => orders.CancelAsync(id, ct);
}
