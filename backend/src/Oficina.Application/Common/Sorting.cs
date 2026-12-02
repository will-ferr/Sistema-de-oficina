using System.Linq.Expressions;

namespace Oficina.Application.Common;

/// <summary>
/// Sortable columns of one list, by the name the API accepts in ?sort=name or ?sort=-name (descending).
/// Only listed columns can be used: anything else falls back to the default order.
/// </summary>
public sealed class SortColumns<T>
{
    private readonly Dictionary<string, Expression<Func<T, object?>>> columns = new(StringComparer.OrdinalIgnoreCase);
    private readonly string defaultKey;
    private readonly bool defaultDescending;

    /// <param name="defaultSort">Order used when none (or an unknown one) is requested, also the tie-breaker.</param>
    public SortColumns(string defaultSort, params (string Key, Expression<Func<T, object?>> Column)[] columns)
    {
        foreach (var (key, column) in columns) this.columns[key] = column;
        (defaultKey, defaultDescending) = Parse(defaultSort);
        if (!this.columns.ContainsKey(defaultKey))
            throw new ArgumentException($"A ordenação padrão '{defaultKey}' não está entre as colunas.", nameof(defaultSort));
    }

    private static (string Key, bool Descending) Parse(string sort) =>
        sort.StartsWith('-') ? (sort[1..], true) : (sort, false);

    public IOrderedQueryable<T> Apply(IQueryable<T> query, string? sort)
    {
        var (key, descending) = string.IsNullOrWhiteSpace(sort) ? (defaultKey, defaultDescending) : Parse(sort.Trim());
        if (!columns.TryGetValue(key, out var column))
            (key, descending, column) = (defaultKey, defaultDescending, columns[defaultKey]);

        var ordered = descending ? query.OrderByDescending(column) : query.OrderBy(column);
        // Ties keep the default order, so paging is stable when many rows share a value.
        if (!string.Equals(key, defaultKey, StringComparison.OrdinalIgnoreCase))
            ordered = defaultDescending ? ordered.ThenByDescending(columns[defaultKey]) : ordered.ThenBy(columns[defaultKey]);
        return ordered;
    }
}
