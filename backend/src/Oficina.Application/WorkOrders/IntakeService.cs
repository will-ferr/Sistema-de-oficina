using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Oficina.Application.Common;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;
using Oficina.Domain.Common;
using Oficina.Domain.WorkOrders;

namespace Oficina.Application.WorkOrders;

public sealed record InspectionInput(FuelLevel? FuelLevel, IReadOnlyList<string> PresentItems, string? Damages, string? Belongings);

public sealed record InspectionDto(
    FuelLevel? FuelLevel, IReadOnlyList<string> PresentItems, string? Damages, string? Belongings, string? InspectedBy,
    DateTimeOffset? UpdatedAt, IReadOnlyList<string> ChecklistItems);

public sealed record PhotoDto(Guid Id, string ContentType, long SizeBytes, string? Caption, string? UploadedBy, DateTimeOffset CreatedAt);

public sealed record StoredFile(Stream Content, string ContentType);

/// <summary>Where uploaded files live (local disk / Docker volume today; object storage could implement it later).</summary>
public interface IFileStorage
{
    Task SaveAsync(string key, Stream content, CancellationToken ct);
    Stream OpenRead(string key);
    void Delete(string key);
}

public sealed class InspectionInputValidator : AbstractValidator<InspectionInput>
{
    public InspectionInputValidator()
    {
        RuleFor(x => x.FuelLevel).IsInEnum().When(x => x.FuelLevel.HasValue);
        RuleFor(x => x.PresentItems).NotNull();
        RuleFor(x => x.Damages).OptionalText(2000);
        RuleFor(x => x.Belongings).OptionalText(1000);
    }
}

/// <summary>Vehicle entry: checklist and photos of the condition in which the vehicle arrived.</summary>
public sealed class IntakeService(IAppDbContext db, IFileStorage storage, ICurrentUser currentUser)
{
    public async Task<InspectionDto> GetInspectionAsync(Guid workOrderId, CancellationToken ct)
    {
        await EnsureOrderAsync(workOrderId, forChange: false, ct);
        var inspection = await db.VehicleInspections.AsNoTracking().SingleOrDefaultAsync(i => i.WorkOrderId == workOrderId, ct);
        return ToDto(inspection);
    }

    public async Task<InspectionDto> SaveInspectionAsync(Guid workOrderId, InspectionInput input, CancellationToken ct)
    {
        await EnsureOrderAsync(workOrderId, forChange: true, ct);
        var inspection = await db.VehicleInspections.SingleOrDefaultAsync(i => i.WorkOrderId == workOrderId, ct);
        if (inspection is null)
        {
            inspection = new VehicleInspection(workOrderId);
            db.VehicleInspections.Add(inspection);
        }

        inspection.Update(input.FuelLevel, input.PresentItems, input.Damages, input.Belongings, currentUser.Name);
        await db.SaveChangesAsync(ct);
        return ToDto(inspection);
    }

    public async Task<IReadOnlyList<PhotoDto>> ListPhotosAsync(Guid workOrderId, CancellationToken ct)
    {
        await EnsureOrderAsync(workOrderId, forChange: false, ct);
        return await db.WorkOrderPhotos.AsNoTracking()
            .Where(p => p.WorkOrderId == workOrderId)
            .OrderBy(p => p.CreatedAt)
            .Select(p => new PhotoDto(p.Id, p.ContentType, p.SizeBytes, p.Caption, p.UploadedBy, p.CreatedAt))
            .ToListAsync(ct);
    }

    public async Task<PhotoDto> UploadPhotoAsync(Guid workOrderId, Stream content, long length, string? caption, CancellationToken ct)
    {
        await EnsureOrderAsync(workOrderId, forChange: true, ct);
        if (length <= 0) throw new DomainException("O arquivo está vazio.", "invalid_image");
        if (length > WorkOrderPhoto.MaxSizeBytes) throw new DomainException("A foto deve ter no máximo 10 MB.", "image_too_large");
        if (await db.WorkOrderPhotos.CountAsync(p => p.WorkOrderId == workOrderId, ct) >= WorkOrderPhoto.MaxPerWorkOrder)
            throw new DomainException($"Limite de {WorkOrderPhoto.MaxPerWorkOrder} fotos por ordem de serviço.", "too_many_photos");

        // The type comes from the file content, not from the name or the header sent by the browser.
        using var buffer = new MemoryStream();
        await content.CopyToAsync(buffer, ct);
        var contentType = WorkOrderPhoto.DetectContentType(buffer.GetBuffer().AsSpan(0, (int)Math.Min(buffer.Length, 16)))
                          ?? throw new DomainException("Envie uma imagem JPEG, PNG ou WebP.", "invalid_image");

        var photo = new WorkOrderPhoto(workOrderId, contentType, buffer.Length, caption, currentUser.Name);
        buffer.Position = 0;
        await storage.SaveAsync(photo.StorageKey, buffer, ct);

        db.WorkOrderPhotos.Add(photo);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            storage.Delete(photo.StorageKey); // no orphan files when the database refuses the record
            throw;
        }

        return new PhotoDto(photo.Id, photo.ContentType, photo.SizeBytes, photo.Caption, photo.UploadedBy, photo.CreatedAt);
    }

    public async Task<StoredFile> OpenPhotoAsync(Guid workOrderId, Guid photoId, CancellationToken ct)
    {
        var photo = await db.WorkOrderPhotos.AsNoTracking().SingleOrDefaultAsync(p => p.Id == photoId && p.WorkOrderId == workOrderId, ct)
                    ?? throw new NotFoundException("Foto", photoId);
        return new StoredFile(storage.OpenRead(photo.StorageKey), photo.ContentType);
    }

    public async Task DeletePhotoAsync(Guid workOrderId, Guid photoId, CancellationToken ct)
    {
        await EnsureOrderAsync(workOrderId, forChange: true, ct);
        var photo = await db.WorkOrderPhotos.SingleOrDefaultAsync(p => p.Id == photoId && p.WorkOrderId == workOrderId, ct)
                    ?? throw new NotFoundException("Foto", photoId);
        db.WorkOrderPhotos.Remove(photo);
        await db.SaveChangesAsync(ct);
        storage.Delete(photo.StorageKey);
    }

    /// <summary>The entry record is evidence: it is frozen once the order is delivered or canceled.</summary>
    private async Task EnsureOrderAsync(Guid workOrderId, bool forChange, CancellationToken ct)
    {
        var status = await db.WorkOrders.IgnoreQueryFilters().Where(o => o.Id == workOrderId).Select(o => (WorkOrderStatus?)o.Status).SingleOrDefaultAsync(ct)
                     ?? throw new NotFoundException("Ordem de serviço", workOrderId);
        if (forChange && status is WorkOrderStatus.Delivered or WorkOrderStatus.Canceled)
            throw new DomainException("A vistoria de uma ordem de serviço entregue ou cancelada não pode ser alterada.", "work_order_locked");
    }

    private static InspectionDto ToDto(VehicleInspection? i) => new(i?.FuelLevel, i?.PresentItems ?? [], i?.Damages, i?.Belongings,
        i?.InspectedBy, i?.UpdatedAt ?? i?.CreatedAt, VehicleInspection.ChecklistItems);
}
