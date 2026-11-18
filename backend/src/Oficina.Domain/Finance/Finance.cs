using Oficina.Domain.Catalog;
using Oficina.Domain.Common;
using Oficina.Domain.Customers;
using Oficina.Domain.People;
using Oficina.Domain.WorkOrders;

namespace Oficina.Domain.Finance;

public enum TransactionType
{
    Receivable,
    Payable
}

public enum TransactionStatus
{
    Open,
    PartiallyPaid,
    Paid,
    Canceled
}

public enum PaymentMethod
{
    Pix,
    Cash,
    CreditCard,
    DebitCard,
    BankTransfer
}

/// <summary>
/// One account receivable or payable. Each installment is its own transaction, linked by
/// <see cref="InstallmentGroupId"/>. Money only counts as received or paid through <see cref="Payment"/>s.
/// </summary>
public sealed class FinancialTransaction : BaseEntity
{
    private readonly List<Payment> _payments = [];

    private FinancialTransaction() { }

    private FinancialTransaction(TransactionType type, Guid categoryId, string description, decimal amount, DateOnly dueDate,
        int installmentNumber, int installmentCount, Guid installmentGroupId, Guid? workOrderId, Guid? customerId, Guid? supplierId,
        bool isInventoryPurchase)
    {
        Type = type;
        CategoryId = categoryId;
        Description = description.Trim();
        Amount = amount;
        DueDate = dueDate;
        InstallmentNumber = installmentNumber;
        InstallmentCount = installmentCount;
        InstallmentGroupId = installmentGroupId;
        WorkOrderId = workOrderId;
        CustomerId = customerId;
        SupplierId = supplierId;
        IsInventoryPurchase = isInventoryPurchase;
        Status = TransactionStatus.Open;
    }

    /// <summary>
    /// Splits a total into monthly installments. Cents that do not divide evenly go to the last one,
    /// so the installments always add up exactly to the total.
    /// </summary>
    public static IReadOnlyList<FinancialTransaction> CreateInstallments(TransactionType type, Guid categoryId, string description,
        decimal total, int installments, DateOnly firstDueDate, Guid? workOrderId = null, Guid? customerId = null, Guid? supplierId = null,
        bool isInventoryPurchase = false)
    {
        if (total <= 0) throw new DomainException("O valor deve ser maior que zero.", "invalid_amount");
        if (installments is < 1 or > 48) throw new DomainException("O parcelamento deve ser de 1 a 48 vezes.", "invalid_installments");

        var groupId = Guid.CreateVersion7();
        var regular = decimal.Floor(total / installments * 100) / 100;
        if (regular <= 0) throw new DomainException("O valor é baixo demais para este parcelamento.", "invalid_installments");

        return Enumerable.Range(1, installments).Select(number =>
        {
            var amount = number == installments ? total - regular * (installments - 1) : regular;
            var text = installments > 1 ? $"{description} ({number}/{installments})" : description;
            return new FinancialTransaction(type, categoryId, text, amount, firstDueDate.AddMonths(number - 1), number, installments,
                groupId, workOrderId, customerId, supplierId, isInventoryPurchase);
        }).ToList();
    }

    public TransactionType Type { get; private set; }
    public TransactionStatus Status { get; private set; }
    public Guid CategoryId { get; private set; }
    public Category? Category { get; private set; }
    public string Description { get; private set; } = string.Empty;
    public decimal Amount { get; private set; }
    public decimal PaidAmount { get; private set; }
    public DateOnly DueDate { get; private set; }
    public int InstallmentNumber { get; private set; }
    public int InstallmentCount { get; private set; }
    public Guid InstallmentGroupId { get; private set; }
    public Guid? WorkOrderId { get; private set; }
    public WorkOrder? WorkOrder { get; private set; }
    public Guid? CustomerId { get; private set; }
    public Customer? Customer { get; private set; }
    public Guid? SupplierId { get; private set; }
    public Supplier? Supplier { get; private set; }
    /// <summary>
    /// Goods bought for stock. Excluded from the expenses of the estimated profit, because their cost
    /// is counted when the part is used in a work order.
    /// </summary>
    public bool IsInventoryPurchase { get; private set; }
    public string? CancelReason { get; private set; }

    /// <summary>PostgreSQL xmin: two simultaneous payments of the same account cannot both succeed.</summary>
    public uint Version { get; private set; }

    public IReadOnlyCollection<Payment> Payments => _payments;

    public decimal Remaining => Amount - PaidAmount;

    public Payment RegisterPayment(decimal amount, PaymentMethod method, DateOnly paidOn, string? notes, Guid? userId, string? userName)
    {
        if (Status == TransactionStatus.Canceled) throw new DomainException("Esta conta está cancelada.", "transaction_canceled");
        if (Status == TransactionStatus.Paid) throw new DomainException("Esta conta já está quitada.", "transaction_paid");
        if (amount <= 0) throw new DomainException("O valor do pagamento deve ser maior que zero.", "invalid_amount");
        if (amount > Remaining)
            throw new DomainException($"O valor informado é maior que o saldo em aberto ({Remaining:C2}).", "payment_exceeds_balance");

        var payment = new Payment(Id, amount, method, paidOn, notes, userId, userName);
        _payments.Add(payment);
        PaidAmount += amount;
        UpdateStatus();
        return payment;
    }

    /// <summary>Undoes a payment registered by mistake. The record stays, flagged, for auditing.</summary>
    public void ReversePayment(Guid paymentId, string reason, DateTimeOffset now)
    {
        if (Status == TransactionStatus.Canceled) throw new DomainException("Esta conta está cancelada.", "transaction_canceled");
        var payment = _payments.SingleOrDefault(p => p.Id == paymentId)
                      ?? throw new DomainException("Pagamento não encontrado nesta conta.", "payment_not_found");
        payment.Reverse(reason, now);
        PaidAmount -= payment.Amount;
        UpdateStatus();
    }

    public void Cancel(string reason)
    {
        if (Status == TransactionStatus.Canceled) throw new DomainException("Esta conta já está cancelada.", "transaction_canceled");
        if (PaidAmount > 0) throw new DomainException("Estorne os pagamentos antes de cancelar esta conta.", "transaction_has_payments");
        if (string.IsNullOrWhiteSpace(reason)) throw new DomainException("Informe o motivo do cancelamento.", "reason_required");
        Status = TransactionStatus.Canceled;
        CancelReason = reason.Trim();
    }

    private void UpdateStatus() => Status = PaidAmount == 0
        ? TransactionStatus.Open
        : PaidAmount < Amount ? TransactionStatus.PartiallyPaid : TransactionStatus.Paid;
}

public sealed class Payment : BaseEntity
{
    private Payment() { }

    internal Payment(Guid financialTransactionId, decimal amount, PaymentMethod method, DateOnly paidOn, string? notes, Guid? userId, string? userName)
    {
        FinancialTransactionId = financialTransactionId;
        Amount = amount;
        Method = method;
        PaidOn = paidOn;
        Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
        UserId = userId;
        UserName = userName;
    }

    public Guid FinancialTransactionId { get; private set; }
    public decimal Amount { get; private set; }
    public PaymentMethod Method { get; private set; }
    public DateOnly PaidOn { get; private set; }
    public string? Notes { get; private set; }
    public Guid? UserId { get; private set; }
    public string? UserName { get; private set; }
    public DateTimeOffset? ReversedAt { get; private set; }
    public string? ReversalReason { get; private set; }

    internal void Reverse(string reason, DateTimeOffset now)
    {
        if (ReversedAt is not null) throw new DomainException("Este pagamento já foi estornado.", "payment_reversed");
        if (string.IsNullOrWhiteSpace(reason)) throw new DomainException("Informe o motivo do estorno.", "reason_required");
        ReversedAt = now;
        ReversalReason = reason.Trim();
    }
}
