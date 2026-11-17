using System.Text.Json;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;

namespace Oficina.API.Extensions;

public static class HealthCheckExtensions
{
    /// <summary>
    /// /health/live: the process is up (no dependency is checked; used to restart a stuck container).
    /// /health/ready: dependencies (database) are reachable; used before routing traffic.
    /// </summary>
    public static WebApplication MapHealthEndpoints(this WebApplication app)
    {
        app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false }).AllowAnonymous();

        app.MapHealthChecks("/health/ready", new HealthCheckOptions
        {
            Predicate = check => check.Tags.Contains("ready"),
            ResponseWriter = async (context, report) =>
            {
                context.Response.ContentType = "application/json";
                await context.Response.WriteAsync(JsonSerializer.Serialize(new
                {
                    status = report.Status.ToString(),
                    durationMs = report.TotalDuration.TotalMilliseconds,
                    checks = report.Entries.ToDictionary(e => e.Key, e => e.Value.Status.ToString())
                }));
            }
        }).AllowAnonymous();

        return app;
    }
}
