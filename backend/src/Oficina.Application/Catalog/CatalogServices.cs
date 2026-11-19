using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Oficina.Application.Common;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;
using Oficina.Domain.Catalog;

namespace Oficina.Application.Catalog;

// ---------------- Categories ----------------

public sealed record CategoryInput(CategoryKind Kind, string Name);
public sealed record CategoryDto(Guid Id, CategoryKind Kind, string Name);

public sealed class CategoryInputValidator : AbstractValidator<CategoryInput>
{
    public CategoryInputValidator()
    {
        RuleFor(x => x.Kind).IsInEnum();
        RuleFor(x => x.Name).RequiredText("o nome", 80);
    }
}

public sealed class CategoryService(IAppDbContext db)
{
    public async Task<IReadOnlyList<CategoryDto>> ListAsync(CategoryKind? kind, CancellationToken ct) =>
        await db.Categories.AsNoTracking()
            .Where(c => kind == null || c.Kind == kind)
            .OrderBy(c => c.Kind).ThenBy(c => c.Name)
            .Select(c => new CategoryDto(c.Id, c.Kind, c.Name))
            .ToListAsync(ct);

    public async Task<CategoryDto> CreateAsync(CategoryInput input, CancellationToken ct)
    {
        await EnsureNameIsFreeAsync(input.Kind, input.Name, null, ct);
        var category = new Category(input.Kind, input.Name);
        db.Categories.Add(category);
        await db.SaveChangesAsync(ct);
        return new CategoryDto(category.Id, category.Kind, category.Name);
    }

    public async Task<CategoryDto> RenameAsync(Guid id, CategoryInput input, CancellationToken ct)
    {
        var category = await db.Categories.SingleOrDefaultAsync(c => c.Id == id, ct) ?? throw new NotFoundException("Categoria", id);
        await EnsureNameIsFreeAsync(category.Kind, input.Name, id, ct);
        category.Rename(input.Name);
        await db.SaveChangesAsync(ct);
        return new CategoryDto(category.Id, category.Kind, category.Name);
    }

    /// <summary>Categories in use cannot be removed (enforced by the database foreign keys: HTTP 409).</summary>
    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var category = await db.Categories.SingleOrDefaultAsync(c => c.Id == id, ct) ?? throw new NotFoundException("Categoria", id);
        db.Categories.Remove(category);
        await db.SaveChangesAsync(ct);
    }

    private async Task EnsureNameIsFreeAsync(CategoryKind kind, string name, Guid? exceptId, CancellationToken ct)
    {
        var trimmed = name.Trim();
        if (await db.Categories.AnyAsync(c => c.Kind == kind && EF.Functions.ILike(c.Name, trimmed) && c.Id != exceptId, ct))
            throw new ConflictException("Já existe uma categoria com este nome.");
    }
}

// ---------------- Service catalog ----------------

public sealed record ServiceOfferingInput(
    string Name, string? Description, Guid CategoryId, decimal DefaultPrice, int EstimatedMinutes,
    ServiceApplicability Applicability, bool IsActive, int? RecommendedIntervalKm = null, int? RecommendedIntervalMonths = null);

public sealed record ServiceOfferingDto(
    Guid Id, string Name, string? Description, Guid CategoryId, string CategoryName, decimal DefaultPrice,
    int EstimatedMinutes, ServiceApplicability Applicability, bool IsActive, int? RecommendedIntervalKm, int? RecommendedIntervalMonths);

public sealed record ServiceOfferingQuery : PageQuery
{
    public Guid? CategoryId { get; init; }
    public ServiceApplicability? Applicability { get; init; }
    public bool? IsActive { get; init; }
}

public sealed class ServiceOfferingInputValidator : AbstractValidator<ServiceOfferingInput>
{
    public ServiceOfferingInputValidator()
    {
        RuleFor(x => x.Name).RequiredText("o nome", 120);
        RuleFor(x => x.Description).OptionalText(1000);
        RuleFor(x => x.CategoryId).NotEmpty().WithMessage("Selecione a categoria.");
        RuleFor(x => x.DefaultPrice).Money("O valor padrão");
        RuleFor(x => x.EstimatedMinutes).InclusiveBetween(1, 60 * 24 * 30).WithMessage("Informe o tempo estimado em minutos.");
        RuleFor(x => x.Applicability).IsInEnum();
        RuleFor(x => x.RecommendedIntervalKm).InclusiveBetween(100, 500_000).WithMessage("Informe o intervalo em km (100 a 500.000).")
            .When(x => x.RecommendedIntervalKm.HasValue);
        RuleFor(x => x.RecommendedIntervalMonths).InclusiveBetween(1, 120).WithMessage("Informe o intervalo em meses (1 a 120).")
            .When(x => x.RecommendedIntervalMonths.HasValue);
    }
}

public sealed class ServiceOfferingService(IAppDbContext db)
{
    public Task<PagedResult<ServiceOfferingDto>> ListAsync(ServiceOfferingQuery query, CancellationToken ct)
    {
        var services = db.ServiceOfferings.AsNoTracking();
        if (query.CategoryId is { } categoryId) services = services.Where(s => s.CategoryId == categoryId);
        if (query.IsActive is { } active) services = services.Where(s => s.IsActive == active);
        if (query.Applicability is { } applicability)
            services = services.Where(s => s.Applicability == applicability || s.Applicability == ServiceApplicability.Both);
        if (query.Like is { } like)
            services = services.Where(s => EF.Functions.ILike(s.Name, like) || EF.Functions.ILike(s.Category!.Name, like));

        return services.OrderBy(s => s.Name).Select(s => new ServiceOfferingDto(s.Id, s.Name, s.Description, s.CategoryId,
                s.Category!.Name, s.DefaultPrice, s.EstimatedMinutes, s.Applicability, s.IsActive, s.RecommendedIntervalKm, s.RecommendedIntervalMonths))
            .ToPagedAsync(query, ct);
    }

    public async Task<ServiceOfferingDto> GetAsync(Guid id, CancellationToken ct) =>
        await db.ServiceOfferings.AsNoTracking().Where(s => s.Id == id)
            .Select(s => new ServiceOfferingDto(s.Id, s.Name, s.Description, s.CategoryId, s.Category!.Name,
                s.DefaultPrice, s.EstimatedMinutes, s.Applicability, s.IsActive, s.RecommendedIntervalKm, s.RecommendedIntervalMonths))
            .SingleOrDefaultAsync(ct)
        ?? throw new NotFoundException("Serviço", id);

    public async Task<ServiceOfferingDto> CreateAsync(ServiceOfferingInput input, CancellationToken ct)
    {
        await ValidateAsync(input, null, ct);
        var service = new ServiceOffering(input.Name, input.CategoryId, input.DefaultPrice, input.EstimatedMinutes, input.Applicability);
        service.Update(input.Name, input.Description, input.CategoryId, input.DefaultPrice, input.EstimatedMinutes,
            input.Applicability, input.IsActive, input.RecommendedIntervalKm, input.RecommendedIntervalMonths);
        db.ServiceOfferings.Add(service);
        await db.SaveChangesAsync(ct);
        return await GetAsync(service.Id, ct);
    }

    public async Task<ServiceOfferingDto> UpdateAsync(Guid id, ServiceOfferingInput input, CancellationToken ct)
    {
        var service = await db.ServiceOfferings.SingleOrDefaultAsync(s => s.Id == id, ct) ?? throw new NotFoundException("Serviço", id);
        await ValidateAsync(input, id, ct);
        service.Update(input.Name, input.Description, input.CategoryId, input.DefaultPrice, input.EstimatedMinutes,
            input.Applicability, input.IsActive, input.RecommendedIntervalKm, input.RecommendedIntervalMonths);
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var service = await db.ServiceOfferings.SingleOrDefaultAsync(s => s.Id == id, ct) ?? throw new NotFoundException("Serviço", id);
        db.ServiceOfferings.Remove(service);
        await db.SaveChangesAsync(ct);
    }

    private async Task ValidateAsync(ServiceOfferingInput input, Guid? exceptId, CancellationToken ct)
    {
        if (!await db.Categories.AnyAsync(c => c.Id == input.CategoryId && c.Kind == CategoryKind.Service, ct))
            throw new NotFoundException("Categoria de serviço", input.CategoryId);

        var name = input.Name.Trim();
        if (await db.ServiceOfferings.AnyAsync(s => EF.Functions.ILike(s.Name, name) && s.Id != exceptId, ct))
            throw new ConflictException("Já existe um serviço com este nome.");
    }
}
