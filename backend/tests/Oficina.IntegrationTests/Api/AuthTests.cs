using System.Net;
using System.Net.Http.Headers;
using Microsoft.AspNetCore.Mvc.Testing;
using Oficina.Application.Auth;
using Oficina.IntegrationTests.Infrastructure;
using Shouldly;

namespace Oficina.IntegrationTests.Api;

[Collection(ApiCollection.Name)]
public class AuthTests(OficinaApiFactory factory)
{
    private const string RefreshCookie = "oficina_rt";

    [Fact]
    public async Task Login_returns_access_token_with_permissions_and_sets_httpOnly_refresh_cookie()
    {
        var client = factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false });

        var response = await client.PostJsonAsync("/api/auth/login",
            new LoginRequest(OficinaApiFactory.AdminEmail, OficinaApiFactory.AdminPassword));

        var auth = await response.ReadAsync<AuthResponse>();
        auth.AccessToken.ShouldNotBeNullOrWhiteSpace();
        auth.User.Roles.ShouldContain(Roles.Admin);
        auth.User.Permissions.ShouldContain(Permissions.Users.Manage);

        var cookie = response.Headers.GetValues("Set-Cookie").Single(c => c.StartsWith(RefreshCookie));
        cookie.ShouldContain("httponly", Case.Insensitive);
        cookie.ShouldContain("samesite=strict", Case.Insensitive);
        cookie.ShouldContain("path=/api/auth", Case.Insensitive);
    }

    [Fact]
    public async Task Wrong_password_is_rejected_with_generic_message()
    {
        var response = await factory.CreateClient().PostJsonAsync("/api/auth/login",
            new LoginRequest(OficinaApiFactory.AdminEmail, "Errada@123"));

        await response.ShouldBeProblemAsync(401, "authentication_failed");
        (await response.ProblemAsync()).GetProperty("detail").GetString().ShouldBe("E-mail ou senha inválidos.");
    }

    [Fact]
    public async Task Invalid_login_payload_returns_field_errors()
    {
        var response = await factory.CreateClient().PostJsonAsync("/api/auth/login", new LoginRequest("nao-e-email", ""));

        await response.ShouldBeProblemAsync(400, "validation_error");
        var errors = (await response.ProblemAsync()).GetProperty("errors");
        errors.GetProperty("email")[0].GetString().ShouldBe("E-mail inválido.");
        errors.GetProperty("password")[0].GetString().ShouldBe("Informe a senha.");
    }

    [Fact]
    public async Task Protected_endpoints_require_a_token()
    {
        var response = await factory.CreateClient().GetAsync("/api/auth/me");

        await response.ShouldBeProblemAsync(401, "authentication_required");
    }

    [Fact]
    public async Task Users_without_permission_get_403()
    {
        var mechanic = await factory.CreateClientWithRoleAsync(Roles.Mechanic);

        var response = await mechanic.GetAsync("/api/users");

        await response.ShouldBeProblemAsync(403, "forbidden");
    }

    [Fact]
    public async Task Refresh_rotates_the_token_and_reusing_an_old_token_revokes_the_session()
    {
        var client = factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false });
        var login = await client.PostJsonAsync("/api/auth/login",
            new LoginRequest(OficinaApiFactory.AdminEmail, OficinaApiFactory.AdminPassword));
        var first = ExtractRefreshCookie(login);

        var refreshed = await RefreshAsync(client, first);
        refreshed.StatusCode.ShouldBe(HttpStatusCode.OK);
        var second = ExtractRefreshCookie(refreshed);
        second.ShouldNotBe(first);

        // The first token was already used: presenting it again looks like theft.
        (await RefreshAsync(client, first)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        // ...and the whole session family is revoked, including the newest token.
        (await RefreshAsync(client, second)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Logout_invalidates_the_refresh_token()
    {
        var client = factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false });
        var login = await client.PostJsonAsync("/api/auth/login",
            new LoginRequest(OficinaApiFactory.AdminEmail, OficinaApiFactory.AdminPassword));
        var token = ExtractRefreshCookie(login);

        var logout = new HttpRequestMessage(HttpMethod.Post, "/api/auth/logout");
        logout.Headers.Add("Cookie", $"{RefreshCookie}={token}");
        (await client.SendAsync(logout)).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        (await RefreshAsync(client, token)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Account_is_locked_after_five_wrong_passwords()
    {
        var admin = await factory.CreateAdminClientAsync();
        var email = $"lock-{Guid.NewGuid():N}@teste.local";
        (await admin.PostJsonAsync("/api/users",
            new CreateUserRequest("Bloqueio", email, OficinaApiFactory.DefaultPassword, [Roles.Attendant])))
            .EnsureSuccessStatusCode();
        var client = factory.CreateClient();

        for (var i = 0; i < 5; i++)
            await client.PostJsonAsync("/api/auth/login", new LoginRequest(email, "Errada@123"));

        var response = await client.PostJsonAsync("/api/auth/login",
            new LoginRequest(email, OficinaApiFactory.DefaultPassword));

        await response.ShouldBeProblemAsync(401);
        (await response.ProblemAsync()).GetProperty("detail").GetString()!.ShouldContain("bloqueada");
    }

    [Fact]
    public async Task Deactivated_user_cannot_log_in()
    {
        var admin = await factory.CreateAdminClientAsync();
        var email = $"inativo-{Guid.NewGuid():N}@teste.local";
        var created = await (await admin.PostJsonAsync("/api/users",
            new CreateUserRequest("Inativo", email, OficinaApiFactory.DefaultPassword, [Roles.Attendant]))).ReadAsync<UserDto>();

        (await admin.PutJsonAsync($"/api/users/{created.Id}",
            new UpdateUserRequest("Inativo", email, false, [Roles.Attendant]))).EnsureSuccessStatusCode();

        var response = await factory.CreateClient().PostJsonAsync("/api/auth/login",
            new LoginRequest(email, OficinaApiFactory.DefaultPassword));
        await response.ShouldBeProblemAsync(401);
    }

    [Fact]
    public async Task Admin_cannot_deactivate_themselves()
    {
        var admin = await factory.CreateAdminClientAsync();
        var me = await (await admin.GetAsync("/api/auth/me")).ReadAsync<CurrentUserDto>();

        var response = await admin.PutJsonAsync($"/api/users/{me.Id}",
            new UpdateUserRequest(me.Name, me.Email, false, [Roles.Admin]));

        await response.ShouldBeProblemAsync(422, "cannot_deactivate_self");
    }

    [Fact]
    public async Task Duplicate_email_returns_409()
    {
        var admin = await factory.CreateAdminClientAsync();

        var response = await admin.PostJsonAsync("/api/users",
            new CreateUserRequest("Outro", OficinaApiFactory.AdminEmail, OficinaApiFactory.DefaultPassword, [Roles.Attendant]));

        await response.ShouldBeProblemAsync(409);
    }

    private static string ExtractRefreshCookie(HttpResponseMessage response)
    {
        var header = response.Headers.GetValues("Set-Cookie").Single(c => c.StartsWith(RefreshCookie + "="));
        return header.Split(';')[0][(RefreshCookie.Length + 1)..];
    }

    private static Task<HttpResponseMessage> RefreshAsync(HttpClient client, string token)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/refresh");
        request.Headers.Add("Cookie", $"{RefreshCookie}={token}");
        return client.SendAsync(request);
    }
}
