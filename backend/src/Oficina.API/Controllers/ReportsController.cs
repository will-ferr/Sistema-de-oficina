using Microsoft.AspNetCore.Mvc;
using Oficina.API.Authorization;
using Oficina.Application.Auth;
using Oficina.Application.Common.Exceptions;
using Oficina.Application.Reports;

namespace Oficina.API.Controllers;

[ApiController]
[Route("api/dashboard")]
public sealed class DashboardController(DashboardService dashboard) : ControllerBase
{
    [HttpGet, HasPermission(Permissions.Dashboard.View)]
    public Task<DashboardDto> Get(CancellationToken ct) => dashboard.GetAsync(ct);
}

[ApiController]
[Route("api/reports")]
[HasPermission(Permissions.Reports.View)]
public sealed class ReportsController(ReportService reports, IReportExporter exporter) : ControllerBase
{
    [HttpGet("{kind}")]
    public Task<ReportTable> Get(string kind, [FromQuery] DateOnly from, [FromQuery] DateOnly to, [FromQuery] Guid? vehicleId, CancellationToken ct) =>
        reports.BuildAsync(kind, from, to, vehicleId, ct);

    [HttpGet("{kind}/export")]
    public async Task<IActionResult> Export(string kind, [FromQuery] DateOnly from, [FromQuery] DateOnly to, [FromQuery] Guid? vehicleId,
        [FromQuery] string format, CancellationToken ct)
    {
        var report = await reports.BuildAsync(kind, from, to, vehicleId, ct);
        var file = format switch
        {
            "pdf" => exporter.ToPdf(report),
            "xlsx" => exporter.ToExcel(report),
            _ => throw new NotFoundException("Formato de exportação", format)
        };
        return File(file.Content, file.ContentType, file.FileName);
    }
}
