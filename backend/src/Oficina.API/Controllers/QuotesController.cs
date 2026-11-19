using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Oficina.API.Authorization;
using Oficina.API.Extensions;
using Oficina.Application.Auth;
using Oficina.Application.WorkOrders;

namespace Oficina.API.Controllers;

[ApiController]
[Route("api/work-orders/{id:guid}/quote")]
public sealed class QuotesController(QuoteService quotes) : ControllerBase
{
    [HttpGet("pdf"), HasPermission(Permissions.WorkOrders.View)]
    public async Task<IActionResult> Pdf(Guid id, CancellationToken ct) =>
        File(await quotes.GetPdfAsync(id, ct), "application/pdf", "orcamento.pdf");

    [HttpPost("link"), HasPermission(Permissions.WorkOrders.Manage)]
    public Task<QuoteLinkDto> Link(Guid id, CancellationToken ct) => quotes.IssueLinkAsync(id, ct);
}

/// <summary>
/// Pages the customer opens from the link received by WhatsApp. No login: the long random token in the URL
/// is the credential, only its hash is stored, it expires in 7 days and these routes are rate limited.
/// </summary>
[ApiController]
[Route("api/public/quotes/{token}")]
[AllowAnonymous]
[EnableRateLimiting(SecurityExtensions.PublicRateLimitPolicy)]
public sealed class PublicQuotesController(QuoteService quotes) : ControllerBase
{
    [HttpGet]
    public Task<PublicQuoteDto> Get(string token, CancellationToken ct) => quotes.GetPublicAsync(token, ct);

    [HttpGet("pdf")]
    public async Task<IActionResult> Pdf(string token, CancellationToken ct) =>
        File(await quotes.GetPublicPdfAsync(token, ct), "application/pdf", "orcamento.pdf");

    [HttpPost("approve")]
    public Task<PublicQuoteDto> Approve(string token, CancellationToken ct) => quotes.ApproveAsync(token, ct);

    [HttpPost("reject")]
    public Task<PublicQuoteDto> Reject(string token, ReasonRequest request, CancellationToken ct) =>
        quotes.RejectAsync(token, request.Reason, ct);
}
