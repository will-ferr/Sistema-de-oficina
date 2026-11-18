using Oficina.Application.Common.Abstractions;

namespace Oficina.Application.Common;

public static class TransactionExtensions
{
    /// <summary>
    /// Runs the operation inside a database transaction, or joins the one already open (so a work order
    /// operation and the stock/finance operations it triggers commit or roll back together).
    /// </summary>
    public static async Task<T> InTransactionAsync<T>(this IAppDbContext db, Func<Task<T>> operation, CancellationToken ct)
    {
        if (db.Database.CurrentTransaction is not null) return await operation();

        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var result = await operation();
        await transaction.CommitAsync(ct);
        return result;
    }

    public static Task InTransactionAsync(this IAppDbContext db, Func<Task> operation, CancellationToken ct) =>
        db.InTransactionAsync(async () =>
        {
            await operation();
            return true;
        }, ct);
}
