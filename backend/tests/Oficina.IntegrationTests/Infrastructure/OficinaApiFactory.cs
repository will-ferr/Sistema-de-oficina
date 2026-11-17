using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Testcontainers.PostgreSql;

namespace Oficina.IntegrationTests.Infrastructure;

/// <summary>
/// Boots the real API against a real PostgreSQL running in a throwaway container (Testcontainers).
/// No in-memory database: constraints, indexes and concurrency behave exactly as in production.
/// Requires Docker to be running.
/// </summary>
public sealed class OficinaApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly PostgreSqlContainer _database = new PostgreSqlBuilder("postgres:17-alpine")
        .WithDatabase("oficina_tests")
        .Build();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Database", _database.GetConnectionString());
        builder.UseSetting("OTEL_EXPORTER_OTLP_ENDPOINT", "");
    }

    public Task InitializeAsync() => _database.StartAsync();

    public new async Task DisposeAsync()
    {
        await base.DisposeAsync();
        await _database.DisposeAsync();
    }
}

[CollectionDefinition(Name)]
public sealed class ApiCollection : ICollectionFixture<OficinaApiFactory>
{
    public const string Name = "api";
}
