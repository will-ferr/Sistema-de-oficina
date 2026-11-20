using Microsoft.AspNetCore.Mvc;
using Oficina.API.Authorization;
using Oficina.Application.Auth;
using Oficina.Application.WorkOrders;

namespace Oficina.API.Controllers;

/// <summary>Vehicle entry checklist and photos of a work order.</summary>
[ApiController]
[Route("api/work-orders/{id:guid}")]
public sealed class IntakeController(IntakeService intake) : ControllerBase
{
    [HttpGet("inspection"), HasPermission(Permissions.WorkOrders.View)]
    public Task<InspectionDto> GetInspection(Guid id, CancellationToken ct) => intake.GetInspectionAsync(id, ct);

    [HttpPut("inspection"), HasAnyPermission(Permissions.WorkOrders.Manage, Permissions.WorkOrders.Execute)]
    public Task<InspectionDto> SaveInspection(Guid id, InspectionInput input, CancellationToken ct) => intake.SaveInspectionAsync(id, input, ct);

    [HttpGet("photos"), HasPermission(Permissions.WorkOrders.View)]
    public Task<IReadOnlyList<PhotoDto>> ListPhotos(Guid id, CancellationToken ct) => intake.ListPhotosAsync(id, ct);

    [HttpPost("photos"), HasAnyPermission(Permissions.WorkOrders.Manage, Permissions.WorkOrders.Execute)]
    [RequestSizeLimit(11 * 1024 * 1024)]
    public async Task<ActionResult<PhotoDto>> UploadPhoto(Guid id, IFormFile file, [FromForm] string? caption, CancellationToken ct)
    {
        await using var stream = file.OpenReadStream();
        return StatusCode(StatusCodes.Status201Created, await intake.UploadPhotoAsync(id, stream, file.Length, caption, ct));
    }

    [HttpGet("photos/{photoId:guid}"), HasPermission(Permissions.WorkOrders.View)]
    public async Task<IActionResult> GetPhoto(Guid id, Guid photoId, CancellationToken ct)
    {
        var file = await intake.OpenPhotoAsync(id, photoId, ct);
        Response.Headers.CacheControl = "private, max-age=3600";
        return File(file.Content, file.ContentType);
    }

    [HttpDelete("photos/{photoId:guid}"), HasPermission(Permissions.WorkOrders.Manage)]
    public async Task<IActionResult> DeletePhoto(Guid id, Guid photoId, CancellationToken ct)
    {
        await intake.DeletePhotoAsync(id, photoId, ct);
        return NoContent();
    }
}
