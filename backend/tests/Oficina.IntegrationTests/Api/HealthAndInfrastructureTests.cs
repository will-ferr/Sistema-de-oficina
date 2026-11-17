using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Oficina.IntegrationTests.Infrastructure;
using Shouldly;

namespace Oficina.IntegrationTests.Api;

[Collection(ApiCollection.Name)]
public class HealthAndInfrastructureTests(OficinaApiFactory factory)
{
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task Liveness_probe_answers_without_touching_dependencies()
    {
        var response = await _client.GetAsync("/health/live");

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Readiness_probe_reports_the_database_as_healthy()
    {
        var response = await _client.GetAsync("/health/ready");

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("status").GetString().ShouldBe("Healthy");
        body.GetProperty("checks").GetProperty("database").GetString().ShouldBe("Healthy");
    }

    [Fact]
    public async Task Every_response_carries_a_trace_id_header()
    {
        var response = await _client.GetAsync("/health/live");

        response.Headers.TryGetValues("X-Trace-Id", out var values).ShouldBeTrue();
        values!.Single().ShouldNotBeNullOrWhiteSpace();
    }

    [Fact]
    public async Task Unknown_routes_return_problem_details_with_trace_id()
    {
        var client = await factory.CreateAdminClientAsync();

        var response = await client.GetAsync("/api/rota-inexistente");

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        response.Content.Headers.ContentType?.MediaType.ShouldBe("application/problem+json");
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("traceId").GetString().ShouldNotBeNullOrWhiteSpace();
    }
}
