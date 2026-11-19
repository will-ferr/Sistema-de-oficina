using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Oficina.Application.Common;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;
using Oficina.Domain.Common;
using Oficina.Domain.WorkOrders;

namespace Oficina.Application.WorkOrders;

public enum QuoteState
{
    Pending,
    Approved,
    Rejected,
    Expired,
    Changed,
    Unavailable
}

public sealed record QuoteLinkDto(string Path, DateTimeOffset ExpiresAt);

public sealed record QuoteLine(string Description, decimal Quantity, decimal UnitPrice, decimal Discount, decimal Total);

/// <summary>What the customer sees through the link: no internal notes, costs or staff data.</summary>
public sealed record PublicQuoteDto(
    string WorkshopName, string? WorkshopPhone, int Number, string CustomerFirstName, string Vehicle, string Plate,
    string ReportedProblem, string? Diagnosis, IReadOnlyList<QuoteLine> Items, decimal Subtotal, decimal Discount, decimal Total,
    DateTimeOffset ExpiresAt, QuoteState State);

public sealed record QuoteDocumentModel(
    WorkshopOptions Workshop, int Number, DateTimeOffset IssuedAt, string CustomerName, string Vehicle, string Plate, int Mileage,
    string ReportedProblem, string? Diagnosis, IReadOnlyList<QuoteLine> Items, decimal Subtotal, decimal Discount, decimal Total,
    DateTimeOffset? ValidUntil);

public interface IQuotePdfGenerator
{
    byte[] Generate(QuoteDocumentModel quote);
}

/// <summary>Quote PDF and the customer approval link.</summary>
public sealed class QuoteService(
    IAppDbContext db, WorkOrderService workOrders, IQuotePdfGenerator pdf, IOptions<WorkshopOptions> workshop,
    ICurrentUser currentUser, TimeProvider clock)
{
    public static readonly TimeSpan LinkLifetime = TimeSpan.FromDays(7);

    /// <summary>Creates a new link (invalidating the previous one). The token goes only to the customer.</summary>
    public async Task<QuoteLinkDto> IssueLinkAsync(Guid workOrderId, CancellationToken ct)
    {
        var order = await db.WorkOrders.IgnoreQueryFilters().Include(o => o.Items).Include(o => o.History)
                        .AsSplitQuery().SingleOrDefaultAsync(o => o.Id == workOrderId, ct)
                    ?? throw new NotFoundException("Ordem de serviço", workOrderId);

        var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).Replace('+', '-').Replace('/', '_').TrimEnd('=');
        var expiresAt = clock.GetUtcNow().Add(LinkLifetime);
        order.IssueQuoteLink(Hash(token), expiresAt, new WorkOrderActor(currentUser.UserId, currentUser.Name, clock.GetUtcNow()));
        await db.SaveChangesAsync(ct);
        return new QuoteLinkDto($"/orcamento/{token}", expiresAt);
    }

    public async Task<byte[]> GetPdfAsync(Guid workOrderId, CancellationToken ct)
    {
        var o = await workOrders.GetAsync(workOrderId, ct);
        return pdf.Generate(new QuoteDocumentModel(workshop.Value, o.Number, clock.GetUtcNow(), o.CustomerName,
            $"{o.VehicleBrand} {o.VehicleModel} {o.VehicleModelYear}", o.VehiclePlate, o.EntryMileage, o.ReportedProblem, o.Diagnosis,
            o.Items.Select(i => new QuoteLine(i.Description, i.Quantity, i.UnitPrice, i.Discount, i.Total)).ToList(),
            o.Subtotal, o.Discount, o.Total, o.QuoteExpiresAt));
    }

    public async Task<PublicQuoteDto> GetPublicAsync(string token, CancellationToken ct)
    {
        var order = await LoadByTokenAsync(token, ct);
        return ToPublic(order);
    }

    public async Task<byte[]> GetPublicPdfAsync(string token, CancellationToken ct) =>
        await GetPdfAsync((await LoadByTokenAsync(token, ct)).Id, ct);

    public async Task<PublicQuoteDto> ApproveAsync(string token, CancellationToken ct)
    {
        var order = await LoadByTokenAsync(token, ct, tracked: true);
        order.ApproveByCustomer(clock.GetUtcNow());
        await db.SaveChangesAsync(ct);
        return ToPublic(order);
    }

    public async Task<PublicQuoteDto> RejectAsync(string token, string reason, CancellationToken ct)
    {
        var order = await LoadByTokenAsync(token, ct, tracked: true);
        order.RejectByCustomer(reason, clock.GetUtcNow());
        await db.SaveChangesAsync(ct);
        return ToPublic(order);
    }

    private async Task<WorkOrder> LoadByTokenAsync(string token, CancellationToken ct, bool tracked = false)
    {
        var hash = Hash(token);
        var query = db.WorkOrders.IgnoreQueryFilters()
            .Include(o => o.Items).Include(o => o.History).Include(o => o.Customer).Include(o => o.Vehicle)
            .AsSplitQuery();
        if (!tracked) query = query.AsNoTracking();
        // Same answer for "never existed" and "replaced by a newer link": nothing to learn by guessing.
        return await query.SingleOrDefaultAsync(o => o.QuoteTokenHash == hash, ct)
               ?? throw new NotFoundException("Orçamento", "link");
    }

    private PublicQuoteDto ToPublic(WorkOrder o)
    {
        var now = clock.GetUtcNow();
        var state = o.Status == WorkOrderStatus.Canceled ? QuoteState.Unavailable
            : o.CustomerRejectionReason is not null ? QuoteState.Rejected
            : o.Status != WorkOrderStatus.AwaitingApproval ? QuoteState.Approved
            : now > o.QuoteExpiresAt ? QuoteState.Expired
            : o.Total != o.QuoteTotal ? QuoteState.Changed
            : QuoteState.Pending;

        return new PublicQuoteDto(workshop.Value.Name, workshop.Value.Phone, o.Number, o.Customer!.Name.Split(' ')[0],
            $"{o.Vehicle!.Brand} {o.Vehicle.Model} {o.Vehicle.ModelYear}", o.Vehicle.Plate, o.ReportedProblem, o.Diagnosis,
            o.Items.OrderBy(i => i.CreatedAt).ThenBy(i => i.Id)
                .Select(i => new QuoteLine(i.Description, i.Quantity, i.UnitPrice, i.Discount, i.Total)).ToList(),
            o.Subtotal, o.Discount, o.Total, o.QuoteExpiresAt!.Value, state);
    }

    private static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}
