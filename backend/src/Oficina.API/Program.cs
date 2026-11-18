using System.Diagnostics;
using System.Globalization;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.OpenApi;
using Oficina.API.Extensions;
using Oficina.API.Infrastructure;
using Oficina.API.Middlewares;
using Oficina.Application;
using Oficina.Application.Common.Abstractions;
using Oficina.Infrastructure;
using Oficina.Infrastructure.Persistence;
using Serilog;

// Minimal logger for startup failures; replaced by the configured one once the host is built.
Log.Logger = new LoggerConfiguration().WriteTo.Console().CreateLogger();

// Texts composed on the server (work order history, messages) always use Brazilian formats,
// whatever the locale of the machine or container.
CultureInfo.DefaultThreadCurrentCulture = CultureInfo.GetCultureInfo("pt-BR");
CultureInfo.DefaultThreadCurrentUICulture = CultureInfo.GetCultureInfo("pt-BR");

try
{
    var builder = WebApplication.CreateBuilder(args);

    builder.AddObservability();

    builder.Services
        .AddApplication()
        .AddInfrastructure(builder.Configuration)
        .AddApiSecurity(builder.Configuration);

    builder.Services.AddHttpContextAccessor();
    builder.Services.AddScoped<ICurrentUser, HttpContextCurrentUser>();

    builder.Services
        .AddControllers(options => options.Filters.Add<ValidationFilter>())
        .AddJsonOptions(options => options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
    builder.Services.AddProblemDetails(options => options.CustomizeProblemDetails = context =>
        context.ProblemDetails.Extensions["traceId"] =
            Activity.Current?.TraceId.ToString() ?? context.HttpContext.TraceIdentifier);
    builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

    builder.Services.AddEndpointsApiExplorer();
    builder.Services.AddSwaggerGen(options =>
    {
        options.SwaggerDoc("v1", new OpenApiInfo { Title = "Oficina API", Version = "v1" });
        options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
        {
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
            Description = "Access token obtido em POST /api/auth/login"
        });
        options.AddSecurityRequirement(document => new OpenApiSecurityRequirement
        {
            [new OpenApiSecuritySchemeReference("Bearer", document)] = []
        });
    });

    var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
    builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy
        .WithOrigins(allowedOrigins)
        .AllowAnyHeader()
        .AllowAnyMethod()
        .AllowCredentials()
        .WithExposedHeaders(TraceIdHeaderMiddleware.HeaderName, "Content-Disposition")));

    // Behind the nginx of the production stack: the real client IP is needed by the login rate limit.
    var behindProxy = builder.Configuration.GetValue<bool>("Proxy:TrustForwardedHeaders");
    if (behindProxy)
    {
        builder.Services.Configure<ForwardedHeadersOptions>(options =>
        {
            options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
            options.ForwardLimit = 1;
            options.KnownIPNetworks.Clear(); // the API is reachable only from the private compose network
            options.KnownProxies.Clear();
        });
    }

    var app = builder.Build();

    await using (var scope = app.Services.CreateAsyncScope())
        await scope.ServiceProvider.GetRequiredService<DatabaseInitializer>().InitializeAsync();

    if (behindProxy) app.UseForwardedHeaders();
    app.UseMiddleware<TraceIdHeaderMiddleware>();
    // Outside the exception handler, so the log shows the final status (422, 409...) and not a false 500.
    app.UseSerilogRequestLogging();
    app.UseExceptionHandler();
    app.UseStatusCodeProblems();

    if (app.Environment.IsDevelopment())
    {
        app.UseSwagger();
        app.UseSwaggerUI();
    }

    app.UseCors();
    app.UseRateLimiter();
    app.UseAuthentication();
    app.UseAuthorization();
    app.MapControllers();
    app.MapHealthEndpoints();

    app.Run();
}
catch (Exception ex) when (ex is not HostAbortedException)
{
    Log.Fatal(ex, "A aplicação foi encerrada inesperadamente");
    throw;
}
finally
{
    Log.CloseAndFlush();
}

// Exposed for WebApplicationFactory in the integration tests.
public partial class Program;
