using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace Oficina.API.Middlewares;

/// <summary>Converts any unhandled exception into an RFC 7807 problem response.</summary>
public sealed class GlobalExceptionHandler(
    IProblemDetailsService problemDetailsService,
    ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        var mapping = ProblemMapping.From(exception);

        if (mapping.IsServerError)
            logger.LogError(exception, "Erro não tratado em {Method} {Path}",
                httpContext.Request.Method, httpContext.Request.Path);
        else
            logger.LogInformation("Requisição rejeitada ({Code}): {Message}", mapping.Code, exception.Message);

        var problem = mapping.Errors is null
            ? new ProblemDetails()
            : new ValidationProblemDetails(mapping.Errors);

        problem.Status = mapping.Status;
        problem.Title = mapping.Title;
        problem.Detail = mapping.Detail;
        problem.Extensions["code"] = mapping.Code;

        httpContext.Response.StatusCode = mapping.Status;
        return await problemDetailsService.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = problem,
            Exception = exception
        });
    }
}
