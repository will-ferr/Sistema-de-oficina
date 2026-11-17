using FluentValidation;

namespace Oficina.Application.Auth;

public sealed record LoginRequest(string Email, string Password);

public sealed record CurrentUserDto(
    Guid Id, string Name, string Email, IReadOnlyList<string> Roles, IReadOnlyList<string> Permissions);

public sealed record AuthResponse(string AccessToken, DateTimeOffset ExpiresAt, CurrentUserDto User);

/// <summary>Auth result plus the refresh token, which the API puts in an httpOnly cookie (never in the body).</summary>
public sealed record AuthSession(AuthResponse Response, string RefreshToken, DateTimeOffset RefreshTokenExpiresAt);

public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);

public sealed record UserDto(
    Guid Id, string Name, string Email, bool IsActive, IReadOnlyList<string> Roles, DateTimeOffset? LastLoginAt);

public sealed record CreateUserRequest(string Name, string Email, string Password, IReadOnlyList<string> Roles);

public sealed record UpdateUserRequest(string Name, string Email, bool IsActive, IReadOnlyList<string> Roles);

public sealed record ResetPasswordRequest(string NewPassword);

public sealed record RoleDto(string Name, IReadOnlyList<string> Permissions);

public interface IAuthService
{
    Task<AuthSession> LoginAsync(LoginRequest request, CancellationToken ct);
    Task<AuthSession> RefreshAsync(string refreshToken, CancellationToken ct);
    Task LogoutAsync(string refreshToken, CancellationToken ct);
    Task<CurrentUserDto> GetCurrentUserAsync(Guid userId, CancellationToken ct);
    Task ChangePasswordAsync(Guid userId, ChangePasswordRequest request, CancellationToken ct);
}

public interface IUserAdminService
{
    Task<IReadOnlyList<UserDto>> ListAsync(CancellationToken ct);
    Task<UserDto> CreateAsync(CreateUserRequest request, CancellationToken ct);
    Task<UserDto> UpdateAsync(Guid id, UpdateUserRequest request, CancellationToken ct);
    Task ResetPasswordAsync(Guid id, ResetPasswordRequest request, CancellationToken ct);
    Task<IReadOnlyList<RoleDto>> ListRolesAsync(CancellationToken ct);
}

internal static class PasswordRules
{
    public static IRuleBuilderOptions<T, string> StrongPassword<T>(this IRuleBuilder<T, string> rule) => rule
        .NotEmpty().WithMessage("Informe a senha.")
        .MinimumLength(8).WithMessage("A senha deve ter pelo menos 8 caracteres.")
        .Matches("[A-Z]").WithMessage("A senha deve conter uma letra maiúscula.")
        .Matches("[a-z]").WithMessage("A senha deve conter uma letra minúscula.")
        .Matches("[0-9]").WithMessage("A senha deve conter um número.");
}

public sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().WithMessage("Informe o e-mail.").EmailAddress().WithMessage("E-mail inválido.");
        RuleFor(x => x.Password).NotEmpty().WithMessage("Informe a senha.");
    }
}

public sealed class ChangePasswordRequestValidator : AbstractValidator<ChangePasswordRequest>
{
    public ChangePasswordRequestValidator()
    {
        RuleFor(x => x.CurrentPassword).NotEmpty().WithMessage("Informe a senha atual.");
        RuleFor(x => x.NewPassword).StrongPassword();
    }
}

public sealed class CreateUserRequestValidator : AbstractValidator<CreateUserRequest>
{
    public CreateUserRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().WithMessage("Informe o nome.").MaximumLength(150);
        RuleFor(x => x.Email).NotEmpty().WithMessage("Informe o e-mail.").EmailAddress().WithMessage("E-mail inválido.");
        RuleFor(x => x.Password).StrongPassword();
        RuleFor(x => x.Roles).NotEmpty().WithMessage("Selecione ao menos um perfil.");
        RuleForEach(x => x.Roles).Must(r => Auth.Roles.DefaultPermissions.ContainsKey(r)).WithMessage("Perfil inválido.");
    }
}

public sealed class UpdateUserRequestValidator : AbstractValidator<UpdateUserRequest>
{
    public UpdateUserRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().WithMessage("Informe o nome.").MaximumLength(150);
        RuleFor(x => x.Email).NotEmpty().WithMessage("Informe o e-mail.").EmailAddress().WithMessage("E-mail inválido.");
        RuleFor(x => x.Roles).NotEmpty().WithMessage("Selecione ao menos um perfil.");
        RuleForEach(x => x.Roles).Must(r => Auth.Roles.DefaultPermissions.ContainsKey(r)).WithMessage("Perfil inválido.");
    }
}

public sealed class ResetPasswordRequestValidator : AbstractValidator<ResetPasswordRequest>
{
    public ResetPasswordRequestValidator() => RuleFor(x => x.NewPassword).StrongPassword();
}
