using FluentValidation;
using Oficina.Application.Common;
using Oficina.Domain.Vehicles;
using Oficina.Domain.WorkOrders;

namespace Oficina.Application.WorkOrders;

public sealed record CreateWorkOrderRequest(
    Guid CustomerId, Guid VehicleId, int EntryMileage, string ReportedProblem, DateOnly? ExpectedDeliveryAt, string? InternalNotes);

public sealed record UpdateWorkOrderRequest(string ReportedProblem, DateOnly? ExpectedDeliveryAt, string? InternalNotes, decimal Discount);

public sealed record DiagnosisRequest(string Diagnosis);

public sealed record AddWorkOrderItemRequest(
    WorkOrderItemType Type, Guid? ServiceOfferingId, Guid? ProductId, string? Description, decimal Quantity,
    /// <summary>When omitted, the catalog price of the service or product is used.</summary>
    decimal? UnitPrice,
    decimal Discount, Guid? MechanicId);

public sealed record UpdateWorkOrderItemRequest(string Description, decimal Quantity, decimal UnitPrice, decimal Discount, Guid? MechanicId);

public sealed record ReasonRequest(string Reason);

public sealed record MaintenanceRecordRequest(DateOnly Date, int Mileage, string Summary);

public sealed record WorkOrderQuery : PageQuery
{
    public WorkOrderStatus? Status { get; init; }
    public Guid? CustomerId { get; init; }
    public Guid? VehicleId { get; init; }
    public bool? OpenOnly { get; init; }
}

public sealed record WorkOrderListItem(
    Guid Id, int Number, WorkOrderStatus Status, Guid CustomerId, string CustomerName, Guid VehicleId, string VehiclePlate,
    string VehicleBrand, string VehicleModel, decimal Total, DateOnly? ExpectedDeliveryAt, DateTimeOffset CreatedAt);

public sealed record WorkOrderItemDto(
    Guid Id, WorkOrderItemType Type, Guid? ServiceOfferingId, Guid? ProductId, Guid? MechanicId, string? MechanicName,
    string Description, decimal Quantity, string? Unit, decimal UnitPrice, decimal Discount, decimal Total,
    ItemStockStatus StockStatus, decimal? AvailableStock);

public sealed record WorkOrderHistoryDto(
    Guid Id, WorkOrderEventType Type, string Description, WorkOrderStatus? FromStatus, WorkOrderStatus? ToStatus,
    string? UserName, DateTimeOffset CreatedAt);

public sealed record WorkOrderDetails(
    Guid Id, int Number, WorkOrderStatus Status, Guid CustomerId, string CustomerName, string CustomerPhone, string? CustomerWhatsApp,
    Guid VehicleId, string VehiclePlate, string VehicleBrand, string VehicleModel, int VehicleModelYear, VehicleType VehicleType,
    int EntryMileage, string ReportedProblem, string? Diagnosis, DateOnly? ExpectedDeliveryAt, string? InternalNotes,
    decimal Subtotal, decimal Discount, decimal Total, decimal ApprovedTotal,
    DateTimeOffset CreatedAt, DateTimeOffset? ApprovedAt, DateTimeOffset? StartedAt, DateTimeOffset? CompletedAt,
    DateTimeOffset? DeliveredAt, DateTimeOffset? CanceledAt, string? CancelReason, DateTimeOffset? InvoicedAt,
    DateTimeOffset? QuoteExpiresAt, DateTimeOffset? CustomerRespondedAt, string? CustomerRejectionReason,
    IReadOnlyList<WorkOrderItemDto> Items, IReadOnlyList<WorkOrderHistoryDto> History);

public sealed record MaintenanceRecordDto(
    Guid Id, DateOnly Date, int Mileage, string Summary, Guid? WorkOrderId, int? WorkOrderNumber, decimal? Total);

public sealed class CreateWorkOrderRequestValidator : AbstractValidator<CreateWorkOrderRequest>
{
    public CreateWorkOrderRequestValidator()
    {
        RuleFor(x => x.CustomerId).NotEmpty().WithMessage("Selecione o cliente.");
        RuleFor(x => x.VehicleId).NotEmpty().WithMessage("Selecione o veículo.");
        RuleFor(x => x.EntryMileage).GreaterThanOrEqualTo(0).WithMessage("A quilometragem não pode ser negativa.");
        RuleFor(x => x.ReportedProblem).RequiredText("o problema relatado", 2000);
        RuleFor(x => x.InternalNotes).OptionalText(2000);
    }
}

public sealed class UpdateWorkOrderRequestValidator : AbstractValidator<UpdateWorkOrderRequest>
{
    public UpdateWorkOrderRequestValidator()
    {
        RuleFor(x => x.ReportedProblem).RequiredText("o problema relatado", 2000);
        RuleFor(x => x.InternalNotes).OptionalText(2000);
        RuleFor(x => x.Discount).Money("O desconto");
    }
}

public sealed class DiagnosisRequestValidator : AbstractValidator<DiagnosisRequest>
{
    public DiagnosisRequestValidator() => RuleFor(x => x.Diagnosis).RequiredText("o diagnóstico", 4000);
}

public sealed class AddWorkOrderItemRequestValidator : AbstractValidator<AddWorkOrderItemRequest>
{
    public AddWorkOrderItemRequestValidator()
    {
        RuleFor(x => x.Type).IsInEnum();
        RuleFor(x => x.ServiceOfferingId).NotEmpty().WithMessage("Selecione o serviço.").When(x => x.Type == WorkOrderItemType.Service);
        RuleFor(x => x.ProductId).NotEmpty().WithMessage("Selecione o produto.").When(x => x.Type == WorkOrderItemType.Product);
        RuleFor(x => x.Description).NotEmpty().WithMessage("Descreva a mão de obra.").When(x => x.Type == WorkOrderItemType.Labor);
        RuleFor(x => x.UnitPrice).NotNull().WithMessage("Informe o valor da mão de obra.").When(x => x.Type == WorkOrderItemType.Labor);
        RuleFor(x => x.Description).OptionalText(250);
        RuleFor(x => x.Quantity).GreaterThan(0).WithMessage("A quantidade deve ser maior que zero.")
            .PrecisionScale(18, 3, true).WithMessage("Use no máximo 3 casas decimais.");
        RuleFor(x => x.UnitPrice!.Value).Money("O valor unitário").When(x => x.UnitPrice.HasValue);
        RuleFor(x => x.Discount).Money("O desconto");
    }
}

public sealed class UpdateWorkOrderItemRequestValidator : AbstractValidator<UpdateWorkOrderItemRequest>
{
    public UpdateWorkOrderItemRequestValidator()
    {
        RuleFor(x => x.Description).RequiredText("a descrição", 250);
        RuleFor(x => x.Quantity).GreaterThan(0).WithMessage("A quantidade deve ser maior que zero.")
            .PrecisionScale(18, 3, true).WithMessage("Use no máximo 3 casas decimais.");
        RuleFor(x => x.UnitPrice).Money("O valor unitário");
        RuleFor(x => x.Discount).Money("O desconto");
    }
}

public sealed class ReasonRequestValidator : AbstractValidator<ReasonRequest>
{
    public ReasonRequestValidator() => RuleFor(x => x.Reason).RequiredText("o motivo", 500);
}

public sealed class MaintenanceRecordRequestValidator : AbstractValidator<MaintenanceRecordRequest>
{
    public MaintenanceRecordRequestValidator(TimeProvider clock)
    {
        RuleFor(x => x.Date).LessThanOrEqualTo(_ => BusinessCalendar.Today(clock)).WithMessage("A data não pode estar no futuro.");
        RuleFor(x => x.Mileage).GreaterThanOrEqualTo(0).WithMessage("A quilometragem não pode ser negativa.");
        RuleFor(x => x.Summary).RequiredText("a manutenção realizada", 1000);
    }
}
