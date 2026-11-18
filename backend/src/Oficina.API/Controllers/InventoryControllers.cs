using Microsoft.AspNetCore.Mvc;
using Oficina.API.Authorization;
using Oficina.Application.Auth;
using Oficina.Application.Common;
using Oficina.Application.Inventory;

namespace Oficina.API.Controllers;

[ApiController]
[Route("api/products")]
public sealed class ProductsController(ProductService products, StockService stock) : ControllerBase
{
    [HttpGet, HasPermission(Permissions.Stock.View)]
    public Task<PagedResult<ProductDto>> List([FromQuery] ProductQuery query, CancellationToken ct) => products.ListAsync(query, ct);

    [HttpGet("{id:guid}"), HasPermission(Permissions.Stock.View)]
    public Task<ProductDto> Get(Guid id, CancellationToken ct) => products.GetAsync(id, ct);

    [HttpPost, HasPermission(Permissions.Stock.Manage)]
    public async Task<ActionResult<ProductDto>> Create(ProductInput input, CancellationToken ct)
    {
        var created = await products.CreateAsync(input, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:guid}"), HasPermission(Permissions.Stock.Manage)]
    public Task<ProductDto> Update(Guid id, ProductInput input, CancellationToken ct) => products.UpdateAsync(id, input, ct);

    [HttpDelete("{id:guid}"), HasPermission(Permissions.Stock.Manage)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await products.DeleteAsync(id, ct);
        return NoContent();
    }

    [HttpPost("{id:guid}/stock/entry"), HasPermission(Permissions.Stock.Manage)]
    public Task<StockMovementDto> Entry(Guid id, StockEntryRequest request, CancellationToken ct) => stock.EntryAsync(id, request, ct);

    [HttpPost("{id:guid}/stock/exit"), HasPermission(Permissions.Stock.Manage)]
    public Task<StockMovementDto> Exit(Guid id, StockExitRequest request, CancellationToken ct) => stock.ExitAsync(id, request, ct);

    [HttpPost("{id:guid}/stock/adjust"), HasPermission(Permissions.Stock.Adjust)]
    public Task<StockMovementDto> Adjust(Guid id, StockAdjustRequest request, CancellationToken ct) => stock.AdjustAsync(id, request, ct);
}

[ApiController]
[Route("api/stock/movements")]
public sealed class StockMovementsController(StockService stock) : ControllerBase
{
    [HttpGet, HasPermission(Permissions.Stock.View)]
    public Task<PagedResult<StockMovementDto>> List([FromQuery] StockMovementQuery query, CancellationToken ct) =>
        stock.ListMovementsAsync(query, ct);
}
