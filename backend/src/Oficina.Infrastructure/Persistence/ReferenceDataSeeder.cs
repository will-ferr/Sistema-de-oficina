namespace Oficina.Infrastructure.Persistence;

/// <summary>Default reference data (categories etc.). Filled in by the modules that need it.</summary>
internal static class ReferenceDataSeeder
{
    public static Task SeedAsync(AppDbContext db, CancellationToken ct) => Task.CompletedTask;
}
