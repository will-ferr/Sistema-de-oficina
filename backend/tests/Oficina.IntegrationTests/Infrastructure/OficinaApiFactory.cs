using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Oficina.Application.Auth;
using Testcontainers.PostgreSql;

namespace Oficina.IntegrationTests.Infrastructure;

/// <summary>
/// Boots the real API against a real PostgreSQL running in a throwaway container (Testcontainers).
/// No in-memory database: constraints, indexes and concurrency behave exactly as in production.
/// Requires Docker to be running.
/// </summary>
public sealed class OficinaApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const string AdminEmail = "admin@teste.local";
    public const string AdminPassword = "Admin@123456";
    public const string DefaultPassword = "Senha@12345";

    private readonly PostgreSqlContainer _database = new PostgreSqlBuilder("postgres:17-alpine")
        .WithDatabase("oficina_tests")
        .Build();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Database", _database.GetConnectionString());
        builder.UseSetting("OTEL_EXPORTER_OTLP_ENDPOINT", "");
        builder.UseSetting("Database:ApplyMigrations", "true");
        builder.UseSetting("Auth:SecureCookies", "false");
        builder.UseSetting("Auth:LoginAttemptsPerMinute", "100000");
        builder.UseSetting("Auth:PublicRequestsPerMinute", "100000");
        builder.UseSetting("Storage:Path", Path.Combine(Path.GetTempPath(), $"oficina-tests-{Guid.NewGuid():N}"));
        builder.UseSetting("Jwt:Key", "integration-tests-signing-key-0123456789abcdef");
        builder.UseSetting("Jwt:RefreshReuseGraceSeconds", "0");
        builder.UseSetting("Seed:AdminEmail", AdminEmail);
        builder.UseSetting("Seed:AdminPassword", AdminPassword);
    }

    public Task InitializeAsync() => _database.StartAsync();

    public new async Task DisposeAsync()
    {
        await base.DisposeAsync();
        await _database.DisposeAsync();
    }

    /// <summary>Client authenticated as the seeded administrator.</summary>
    public Task<HttpClient> CreateAdminClientAsync() => CreateClientForAsync(AdminEmail, AdminPassword);

    public async Task<HttpClient> CreateClientForAsync(string email, string password)
    {
        var client = CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, password));
        response.EnsureSuccessStatusCode();
        var auth = await response.Content.ReadFromJsonAsync<AuthResponse>(TestJson.Options);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.AccessToken);
        return client;
    }

    /// <summary>Creates a user with the given role (through the API) and returns a client logged in as them.</summary>
    public async Task<HttpClient> CreateClientWithRoleAsync(string role)
    {
        var admin = await CreateAdminClientAsync();
        var email = $"{role.ToLowerInvariant()}-{Guid.NewGuid():N}@teste.local";
        var response = await admin.PostAsJsonAsync("/api/users",
            new CreateUserRequest($"Usuário {role}", email, DefaultPassword, [role]));
        response.EnsureSuccessStatusCode();
        return await CreateClientForAsync(email, DefaultPassword);
    }
}

[CollectionDefinition(Name)]
public sealed class ApiCollection : ICollectionFixture<OficinaApiFactory>
{
    public const string Name = "api";
}
