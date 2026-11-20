using Microsoft.AspNetCore.Mvc;
using Oficina.API.Authorization;
using Oficina.Application.Auth;
using Oficina.Application.Scheduling;
using Oficina.Application.WorkOrders;

namespace Oficina.API.Controllers;

[ApiController]
[Route("api/appointments")]
public sealed class AppointmentsController(AppointmentService appointments) : ControllerBase
{
    [HttpGet, HasPermission(Permissions.WorkOrders.View)]
    public Task<IReadOnlyList<AppointmentDto>> List([FromQuery] DateOnly from, [FromQuery] DateOnly to, [FromQuery] Guid? mechanicId, CancellationToken ct) =>
        appointments.ListAsync(from, to, mechanicId, ct);

    [HttpGet("{id:guid}"), HasPermission(Permissions.WorkOrders.View)]
    public Task<AppointmentDto> Get(Guid id, CancellationToken ct) => appointments.GetAsync(id, ct);

    [HttpPost, HasPermission(Permissions.WorkOrders.Manage)]
    public async Task<ActionResult<AppointmentDto>> Create(AppointmentInput input, CancellationToken ct)
    {
        var created = await appointments.CreateAsync(input, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:guid}"), HasPermission(Permissions.WorkOrders.Manage)]
    public Task<AppointmentDto> Update(Guid id, AppointmentInput input, CancellationToken ct) => appointments.UpdateAsync(id, input, ct);

    [HttpPost("{id:guid}/cancel"), HasPermission(Permissions.WorkOrders.Manage)]
    public Task<AppointmentDto> Cancel(Guid id, ReasonRequest request, CancellationToken ct) => appointments.CancelAsync(id, request.Reason, ct);

    [HttpPost("{id:guid}/no-show"), HasPermission(Permissions.WorkOrders.Manage)]
    public Task<AppointmentDto> NoShow(Guid id, CancellationToken ct) => appointments.MarkNoShowAsync(id, ct);

    [HttpPost("{id:guid}/check-in"), HasPermission(Permissions.WorkOrders.Manage)]
    public Task<WorkOrderDetails> CheckIn(Guid id, CheckInRequest request, CancellationToken ct) => appointments.CheckInAsync(id, request, ct);
}
