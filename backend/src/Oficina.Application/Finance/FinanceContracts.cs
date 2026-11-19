using FluentValidation;
using Oficina.Application.Common;
using Oficina.Domain.Finance;

namespace Oficina.Application.Finance;

public sealed record InvoiceWorkOrderRequest(
    int Installments, DateOnly FirstDueDate,
    /// <summary>When informed, the first installment is registered as received right away.</summary>
    PaymentMethod? ReceiveFirstInstallmentWith);

public sealed record CreateTransactionRequest(
    TransactionType Type, Guid CategoryId, string Description, decimal Amount, int Installments, DateOnly FirstDueDate,
    Guid? CustomerId, Guid? SupplierId, bool IsInventoryPurchase);

public sealed record RegisterPaymentRequest(decimal Amount, PaymentMethod Method, DateOnly PaidOn, string? Notes);

public sealed record StockPurchaseRequest(
    decimal Quantity, decimal UnitCost, Guid? SupplierId, string? Reason, Guid ExpenseCategoryId, DateOnly DueDate, int Installments);

public sealed record TransactionQuery : PageQuery
{
    public TransactionType? Type { get; init; }
    public TransactionStatus? Status { get; init; }
    public bool? Overdue { get; init; }
    /// <summary>Only accounts that still need money to move (open or partially paid).</summary>
    public bool? Pending { get; init; }
    public DateOnly? DueFrom { get; init; }
    public DateOnly? DueTo { get; init; }
    public Guid? WorkOrderId { get; init; }
}

public sealed record TransactionListItem(
    Guid Id, TransactionType Type, TransactionStatus Status, bool IsOverdue, string Description, Guid CategoryId, string CategoryName,
    Guid? CustomerId, string? CustomerName, Guid? SupplierId, string? SupplierName, Guid? WorkOrderId, int? WorkOrderNumber,
    decimal Amount, decimal PaidAmount, decimal Remaining, DateOnly DueDate, int InstallmentNumber, int InstallmentCount);

public sealed record PaymentDto(
    Guid Id, decimal Amount, PaymentMethod Method, DateOnly PaidOn, string? Notes, string? UserName,
    DateTimeOffset? ReversedAt, string? ReversalReason);

/// <param name="ContactPhone">Customer WhatsApp (or phone) for receivables, supplier phone for payables.</param>
public sealed record TransactionDetails(TransactionListItem Transaction, string? CancelReason, IReadOnlyList<PaymentDto> Payments, string? ContactPhone);

/// <summary>Forecast, approved and received values are kept apart, as the business requires.</summary>
public sealed record FinancialSummary(
    DateOnly From, DateOnly To,
    decimal Forecast, decimal Approved, decimal ReceivableOpen, decimal ReceivableOverdue, decimal PayableOpen, decimal PayableOverdue,
    decimal Received, decimal Paid, decimal OperatingExpenses, decimal PartsCost, decimal EstimatedProfit);

public sealed record CashFlowDay(DateOnly Date, decimal Inflow, decimal Outflow, decimal Net, decimal Balance);

public sealed record CashFlowReport(DateOnly From, DateOnly To, decimal OpeningBalance, decimal ClosingBalance, IReadOnlyList<CashFlowDay> Days);

public sealed class InvoiceWorkOrderRequestValidator : AbstractValidator<InvoiceWorkOrderRequest>
{
    public InvoiceWorkOrderRequestValidator() =>
        RuleFor(x => x.Installments).InclusiveBetween(1, 48).WithMessage("O parcelamento deve ser de 1 a 48 vezes.");
}

public sealed class CreateTransactionRequestValidator : AbstractValidator<CreateTransactionRequest>
{
    public CreateTransactionRequestValidator()
    {
        RuleFor(x => x.Type).IsInEnum();
        RuleFor(x => x.CategoryId).NotEmpty().WithMessage("Selecione a categoria.");
        RuleFor(x => x.Description).RequiredText("a descrição", 200);
        RuleFor(x => x.Amount).GreaterThan(0).WithMessage("O valor deve ser maior que zero.")
            .PrecisionScale(18, 2, true).WithMessage("Use no máximo 2 casas decimais.");
        RuleFor(x => x.Installments).InclusiveBetween(1, 48).WithMessage("O parcelamento deve ser de 1 a 48 vezes.");
    }
}

public sealed class RegisterPaymentRequestValidator : AbstractValidator<RegisterPaymentRequest>
{
    public RegisterPaymentRequestValidator(TimeProvider clock)
    {
        RuleFor(x => x.Amount).GreaterThan(0).WithMessage("O valor deve ser maior que zero.")
            .PrecisionScale(18, 2, true).WithMessage("Use no máximo 2 casas decimais.");
        RuleFor(x => x.Method).IsInEnum();
        RuleFor(x => x.PaidOn).LessThanOrEqualTo(_ => BusinessCalendar.Today(clock)).WithMessage("A data do pagamento não pode estar no futuro.");
        RuleFor(x => x.Notes).OptionalText(250);
    }
}

public sealed class StockPurchaseRequestValidator : AbstractValidator<StockPurchaseRequest>
{
    public StockPurchaseRequestValidator()
    {
        RuleFor(x => x.Quantity).GreaterThan(0).WithMessage("Informe uma quantidade maior que zero.")
            .PrecisionScale(18, 3, true).WithMessage("Use no máximo 3 casas decimais.");
        RuleFor(x => x.UnitCost).GreaterThan(0).WithMessage("Informe o custo unitário.")
            .PrecisionScale(18, 2, true).WithMessage("Use no máximo 2 casas decimais.");
        RuleFor(x => x.ExpenseCategoryId).NotEmpty().WithMessage("Selecione a categoria da despesa.");
        RuleFor(x => x.Installments).InclusiveBetween(1, 48).WithMessage("O parcelamento deve ser de 1 a 48 vezes.");
        RuleFor(x => x.Reason).OptionalText(250);
    }
}
