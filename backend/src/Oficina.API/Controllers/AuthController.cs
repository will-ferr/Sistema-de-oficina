using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Oficina.API.Extensions;
using Oficina.Application.Auth;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;

namespace Oficina.API.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(IAuthService auth, ICurrentUser currentUser, IConfiguration configuration) : ControllerBase
{
    /// <summary>Refresh token cookie: httpOnly (unreadable by JavaScript), SameSite=Strict, sent only to /api/auth.</summary>
    public const string RefreshCookie = "oficina_rt";

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(SecurityExtensions.LoginRateLimitPolicy)]
    public async Task<AuthResponse> Login(LoginRequest request, CancellationToken ct)
    {
        var session = await auth.LoginAsync(request, ct);
        SetRefreshCookie(session);
        return session.Response;
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    public async Task<AuthResponse> Refresh(CancellationToken ct)
    {
        var token = Request.Cookies[RefreshCookie]
                    ?? throw new AuthenticationFailedException("Sessão expirada. Faça login novamente.");
        try
        {
            var session = await auth.RefreshAsync(token, ct);
            SetRefreshCookie(session);
            return session.Response;
        }
        catch (AuthenticationFailedException)
        {
            ClearRefreshCookie();
            throw;
        }
    }

    [HttpPost("logout")]
    [AllowAnonymous]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        if (Request.Cookies[RefreshCookie] is { } token)
            await auth.LogoutAsync(token, ct);
        ClearRefreshCookie();
        return NoContent();
    }

    [HttpGet("me")]
    public Task<CurrentUserDto> Me(CancellationToken ct) => auth.GetCurrentUserAsync(currentUser.RequiredUserId, ct);

    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest request, CancellationToken ct)
    {
        await auth.ChangePasswordAsync(currentUser.RequiredUserId, request, ct);
        return NoContent();
    }

    private CookieOptions CookieOptions(DateTimeOffset? expires) => new()
    {
        HttpOnly = true,
        Secure = configuration.GetValue("Auth:SecureCookies", true),
        SameSite = SameSiteMode.Strict,
        Path = "/api/auth",
        Expires = expires
    };

    private void SetRefreshCookie(AuthSession session) =>
        Response.Cookies.Append(RefreshCookie, session.RefreshToken, CookieOptions(session.RefreshTokenExpiresAt));

    private void ClearRefreshCookie() => Response.Cookies.Delete(RefreshCookie, CookieOptions(null));
}
