using System.Diagnostics;

namespace Oficina.API.Middlewares;

/// <summary>
/// Returns the W3C trace id on every response (X-Trace-Id). The frontend shows it on error
/// screens, so a support request can be matched to the exact trace and logs.
/// </summary>
public sealed class TraceIdHeaderMiddleware(RequestDelegate next)
{
    public const string HeaderName = "X-Trace-Id";

    public Task InvokeAsync(HttpContext context)
    {
        context.Response.OnStarting(() =>
        {
            context.Response.Headers[HeaderName] = Activity.Current?.TraceId.ToString() ?? context.TraceIdentifier;
            return Task.CompletedTask;
        });
        return next(context);
    }
}
