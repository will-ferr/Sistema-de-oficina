namespace Oficina.Application.Common.Abstractions;

/// <summary>
/// Persistence contract used by the application services. EF Core's DbContext already is a
/// unit of work + repository, so we expose it through this interface instead of generic repositories.
/// DbSets are added here module by module.
/// </summary>
public interface IAppDbContext
{
    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
