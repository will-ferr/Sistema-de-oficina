using Npgsql;
using Oficina.Application.Common.Observability;
using OpenTelemetry;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;
using Serilog;
using Serilog.Sinks.OpenTelemetry;

namespace Oficina.API.Extensions;

/// <summary>
/// Logs (Serilog, structured), traces and metrics (OpenTelemetry).
/// Everything is exported via OTLP when OTEL_EXPORTER_OTLP_ENDPOINT is set
/// (Aspire Dashboard in development, any OTLP collector in production).
/// </summary>
public static class ObservabilityExtensions
{
    public static WebApplicationBuilder AddObservability(this WebApplicationBuilder builder)
    {
        var otlpEndpoint = builder.Configuration["OTEL_EXPORTER_OTLP_ENDPOINT"];
        var exportOtlp = !string.IsNullOrWhiteSpace(otlpEndpoint);
        var version = typeof(ObservabilityExtensions).Assembly.GetName().Version?.ToString() ?? "unknown";
        var environment = builder.Environment.EnvironmentName;

        builder.Services.AddSerilog((services, logger) =>
        {
            logger.ReadFrom.Configuration(builder.Configuration)
                .ReadFrom.Services(services)
                .Enrich.FromLogContext();

            if (exportOtlp)
            {
                logger.WriteTo.OpenTelemetry(options =>
                {
                    options.Endpoint = otlpEndpoint!;
                    options.Protocol = OtlpProtocol.Grpc;
                    options.ResourceAttributes = new Dictionary<string, object>
                    {
                        ["service.name"] = OficinaTelemetry.ServiceName,
                        ["service.version"] = version,
                        ["deployment.environment"] = environment
                    };
                });
            }
        });

        var otel = builder.Services.AddOpenTelemetry()
            .ConfigureResource(resource => resource
                .AddService(OficinaTelemetry.ServiceName, serviceVersion: version)
                .AddAttributes([new KeyValuePair<string, object>("deployment.environment", environment)]))
            .WithTracing(tracing => tracing
                .AddAspNetCoreInstrumentation(options =>
                    // Health probes run every few seconds and would drown the useful traces.
                    options.Filter = context => !context.Request.Path.StartsWithSegments("/health"))
                .AddHttpClientInstrumentation()
                .AddNpgsql()
                .AddSource(OficinaTelemetry.SourceName))
            .WithMetrics(metrics => metrics
                .AddAspNetCoreInstrumentation()
                .AddHttpClientInstrumentation()
                .AddRuntimeInstrumentation()
                .AddMeter("Npgsql")
                .AddMeter(OficinaTelemetry.SourceName));

        if (exportOtlp)
            otel.UseOtlpExporter();

        return builder;
    }
}
