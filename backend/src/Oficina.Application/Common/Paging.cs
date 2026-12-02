using Microsoft.EntityFrameworkCore;

namespace Oficina.Application.Common;

/// <summary>Query string of list endpoints: ?search=...&amp;page=1&amp;pageSize=20&amp;sort=-total.</summary>
public record PageQuery
{
    public string? Search { get; init; }
    public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 20;

    /// <summary>Column to order by, "-" in front for descending (e.g. -total). Each list declares the accepted names.</summary>
    public string? Sort { get; init; }

    public int SafePage => Math.Max(Page, 1);
    public int SafePageSize => Math.Clamp(PageSize, 1, 100);

    /// <summary>ILIKE pattern for the search term, or null when there is no search.</summary>
    public string? Like => string.IsNullOrWhiteSpace(Search) ? null : $"%{Search.Trim()}%";

    public string SearchDigits => new((Search ?? string.Empty).Where(char.IsAsciiDigit).ToArray());
}

public sealed record PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, int TotalCount)
{
    public int TotalPages => (int)Math.Ceiling(TotalCount / (double)PageSize);
}

public static class PagingExtensions
{
    public static async Task<PagedResult<T>> ToPagedAsync<T>(this IQueryable<T> query, PageQuery page, CancellationToken ct)
    {
        var total = await query.CountAsync(ct);
        var items = await query.Skip((page.SafePage - 1) * page.SafePageSize).Take(page.SafePageSize).ToListAsync(ct);
        return new PagedResult<T>(items, page.SafePage, page.SafePageSize, total);
    }
}
