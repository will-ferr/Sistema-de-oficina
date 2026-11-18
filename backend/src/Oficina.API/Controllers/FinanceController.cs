using Microsoft.AspNetCore.Mvc;
using Oficina.API.Authorization;
using Oficina.Application.Auth;
using Oficina.Application.Common;
using Oficina.Application.Finance;
using Oficina.Application.Inventory;
using Oficina.Application.WorkOrders;

namespace Oficina.API.Controllers;

[ApiController]
[Route("api/finance")]
public sealed class FinanceController(FinanceService finance) : ControllerBase
{
    [HttpGet("transactions"), HasPermission(Permissions.Finance.View)]
    public Task<PagedResult<TransactionListItem>> List([FromQuery] TransactionQuery query, CancellationToken ct) => finance.ListAsync(query, ct);

    [HttpGet("transactions/{id:guid}"), HasPermission(Permissions.Finance.View)]
    public Task<TransactionDetails> Get(Guid id, CancellationToken ct) => finance.GetAsync(id, ct);

    [HttpPost("transactions"), HasPermission(Permissions.Finance.Manage)]
    public async Task<ActionResult<IReadOnlyList<TransactionListItem>>> Create(CreateTransactionRequest request, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await finance.CreateAsync(request, ct));

    [HttpPost("transactions/{id:guid}/payments"), HasPermission(Permissions.Finance.Manage)]
    public Task<TransactionDetails> Pay(Guid id, RegisterPaymentRequest request, CancellationToken ct) => finance.RegisterPaymentAsync(id, request, ct);

    [HttpPost("transactions/{id:guid}/payments/{paymentId:guid}/reverse"), HasPermission(Permissions.Finance.Manage)]
    public Task<TransactionDetails> Reverse(Guid id, Guid paymentId, ReasonRequest request, CancellationToken ct) =>
        finance.ReversePaymentAsync(id, paymentId, request.Reason, ct);

    [HttpPost("transactions/{id:guid}/cancel"), HasPermission(Permissions.Finance.Manage)]
    public Task<TransactionDetails> Cancel(Guid id, ReasonRequest request, CancellationToken ct) => finance.CancelAsync(id, request.Reason, ct);

    [HttpGet("summary"), HasPermission(Permissions.Finance.View)]
    public Task<FinancialSummary> Summary([FromQuery] DateOnly from, [FromQuery] DateOnly to, CancellationToken ct) => finance.GetSummaryAsync(from, to, ct);

    [HttpGet("cash-flow"), HasPermission(Permissions.Finance.View)]
    public Task<CashFlowReport> CashFlow([FromQuery] DateOnly from, [FromQuery] DateOnly to, CancellationToken ct) => finance.GetCashFlowAsync(from, to, ct);
}

[ApiController]
public sealed class WorkOrderBillingController(FinanceService finance) : ControllerBase
{
    [HttpPost("api/work-orders/{id:guid}/invoice"), HasAnyPermission(Permissions.Finance.Manage, Permissions.WorkOrders.Manage)]
    public Task<WorkOrderDetails> Invoice(Guid id, InvoiceWorkOrderRequest request, CancellationToken ct) => finance.InvoiceWorkOrderAsync(id, request, ct);

    [HttpPost("api/work-orders/{id:guid}/invoice/cancel"), HasPermission(Permissions.Finance.Manage)]
    public Task<WorkOrderDetails> CancelInvoice(Guid id, ReasonRequest request, CancellationToken ct) => finance.CancelInvoiceAsync(id, request.Reason, ct);

    /// <summary>Goods received plus the bill to pay for them.</summary>
    [HttpPost("api/products/{id:guid}/stock/purchase"), HasPermission(Permissions.Stock.Manage)]
    public Task<StockMovementDto> Purchase(Guid id, StockPurchaseRequest request, CancellationToken ct) => finance.RegisterStockPurchaseAsync(id, request, ct);
}
