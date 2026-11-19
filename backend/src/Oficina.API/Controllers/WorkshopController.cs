using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Oficina.API.Authorization;
using Oficina.Application.Auth;
using Oficina.Application.Common;
using Oficina.Application.WorkOrders;

namespace Oficina.API.Controllers;

/// <summary>Workshop identification, used by the screens to compose customer messages.</summary>
[ApiController]
[Route("api/workshop")]
public sealed class WorkshopController(IOptions<WorkshopOptions> workshop) : ControllerBase
{
    [HttpGet]
    public WorkshopOptions Get() => workshop.Value;
}

[ApiController]
[Route("api/maintenance/reminders")]
public sealed class MaintenanceRemindersController(MaintenanceReminderService reminders) : ControllerBase
{
    [HttpGet, HasPermission(Permissions.Vehicles.View)]
    public Task<IReadOnlyList<MaintenanceReminderDto>> List([FromQuery] Guid? vehicleId, CancellationToken ct) =>
        reminders.ListAsync(vehicleId, ct);
}
