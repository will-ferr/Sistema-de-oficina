using System.Diagnostics;
using System.Diagnostics.Metrics;

namespace Oficina.Application.Common.Observability;

/// <summary>
/// Custom traces and business metrics of the workshop. Exported through OpenTelemetry
/// (see the API's observability setup). Instruments are created here so every module uses
/// the same names.
/// </summary>
public static class OficinaTelemetry
{
    public const string ServiceName = "oficina-api";
    public const string SourceName = "Oficina";

    public static readonly ActivitySource ActivitySource = new(SourceName);
    public static readonly Meter Meter = new(SourceName);

    public static readonly Counter<long> StockMovements =
        Meter.CreateCounter<long>("oficina.stock.movements", description: "Movimentações de estoque registradas, por tipo");

    public static readonly Counter<long> InsufficientStock =
        Meter.CreateCounter<long>("oficina.stock.insufficient", description: "Operações recusadas por falta de estoque");

    public static readonly Counter<long> WorkOrdersOpened =
        Meter.CreateCounter<long>("oficina.workorders.opened", description: "Ordens de serviço abertas");

    public static readonly Counter<long> WorkOrderTransitions =
        Meter.CreateCounter<long>("oficina.workorders.transitions", description: "Mudanças de status de ordens de serviço, por status de destino");

    public static readonly Counter<long> PaymentsRegistered =
        Meter.CreateCounter<long>("oficina.finance.payments", description: "Pagamentos registrados, por tipo de conta");
}
