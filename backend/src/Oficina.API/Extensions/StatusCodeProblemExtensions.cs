using Microsoft.AspNetCore.Mvc;

namespace Oficina.API.Extensions;

public static class StatusCodeProblemExtensions
{
    /// <summary>
    /// Bodyless error responses produced by the framework (401 from authentication, 403 from
    /// authorization, 404 for unknown routes, 405, 429) become ProblemDetails with pt-BR messages.
    /// </summary>
    public static WebApplication UseStatusCodeProblems(this WebApplication app)
    {
        app.UseStatusCodePages(async context =>
        {
            var http = context.HttpContext;
            var (title, detail, code) = http.Response.StatusCode switch
            {
                401 => ("Não autenticado", "Faça login para continuar.", "authentication_required"),
                403 => ("Acesso negado", "Você não tem permissão para realizar esta operação.", "forbidden"),
                404 => ("Recurso não encontrado", "O endereço solicitado não existe.", "not_found"),
                405 => ("Método não permitido", "Operação não suportada neste endereço.", "method_not_allowed"),
                429 => ("Muitas requisições", "Muitas tentativas em pouco tempo. Aguarde um minuto e tente novamente.", "rate_limited"),
                _ => ("Erro", null, "http_error")
            };

            var problemDetails = http.RequestServices.GetRequiredService<IProblemDetailsService>();
            await problemDetails.WriteAsync(new ProblemDetailsContext
            {
                HttpContext = http,
                ProblemDetails = new ProblemDetails
                {
                    Status = http.Response.StatusCode,
                    Title = title,
                    Detail = detail,
                    Extensions = { ["code"] = code }
                }
            });
        });
        return app;
    }
}
