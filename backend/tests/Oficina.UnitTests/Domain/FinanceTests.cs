using Oficina.Domain.Common;
using Oficina.Domain.Finance;
using Shouldly;

namespace Oficina.UnitTests.Domain;

public class FinanceTests
{
    private static readonly DateOnly Due = new(2026, 1, 31);

    private static FinancialTransaction Account(decimal amount = 100m) =>
        FinancialTransaction.CreateInstallments(TransactionType.Receivable, Guid.NewGuid(), "Conta", amount, 1, Due)[0];

    private static Payment Pay(FinancialTransaction t, decimal amount) =>
        t.RegisterPayment(amount, PaymentMethod.Pix, Due, null, null, "Ana");

    [Fact]
    public void Installments_always_add_up_to_the_total_with_cents_in_the_last_one()
    {
        var installments = FinancialTransaction.CreateInstallments(TransactionType.Receivable, Guid.NewGuid(), "OS 1", 100m, 3, Due);

        installments.Select(i => i.Amount).ShouldBe([33.33m, 33.33m, 33.34m]);
        installments.Sum(i => i.Amount).ShouldBe(100m);
        installments.Select(i => i.InstallmentGroupId).Distinct().ShouldHaveSingleItem();
        installments[2].Description.ShouldBe("OS 1 (3/3)");
    }

    [Fact]
    public void Due_dates_are_monthly_and_respect_short_months()
    {
        var installments = FinancialTransaction.CreateInstallments(TransactionType.Payable, Guid.NewGuid(), "Aluguel", 300m, 3, Due);

        installments.Select(i => i.DueDate).ShouldBe([new DateOnly(2026, 1, 31), new DateOnly(2026, 2, 28), new DateOnly(2026, 3, 31)]);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(49)]
    public void Installment_count_is_limited(int count) =>
        Should.Throw<DomainException>(() => FinancialTransaction.CreateInstallments(TransactionType.Payable, Guid.NewGuid(), "x", 100m, count, Due));

    [Fact]
    public void Partial_payments_move_the_status_until_paid()
    {
        var account = Account(100m);

        Pay(account, 40m);
        account.Status.ShouldBe(TransactionStatus.PartiallyPaid);
        account.Remaining.ShouldBe(60m);

        Pay(account, 60m);
        account.Status.ShouldBe(TransactionStatus.Paid);
    }

    [Fact]
    public void Payment_cannot_exceed_the_balance()
    {
        var account = Account(100m);
        Pay(account, 90m);

        Should.Throw<DomainException>(() => Pay(account, 10.01m)).Code.ShouldBe("payment_exceeds_balance");
    }

    [Fact]
    public void Paid_account_refuses_new_payments()
    {
        var account = Account(100m);
        Pay(account, 100m);

        Should.Throw<DomainException>(() => Pay(account, 1m)).Code.ShouldBe("transaction_paid");
    }

    [Fact]
    public void Reversal_restores_the_balance_and_keeps_the_record()
    {
        var account = Account(100m);
        var payment = Pay(account, 100m);

        account.ReversePayment(payment.Id, "Lançado errado", DateTimeOffset.UtcNow);

        account.Status.ShouldBe(TransactionStatus.Open);
        account.PaidAmount.ShouldBe(0m);
        account.Payments.ShouldHaveSingleItem().ReversedAt.ShouldNotBeNull();
        Should.Throw<DomainException>(() => account.ReversePayment(payment.Id, "De novo", DateTimeOffset.UtcNow)).Code.ShouldBe("payment_reversed");
    }

    [Fact]
    public void Account_with_payments_cannot_be_canceled()
    {
        var account = Account(100m);
        Pay(account, 10m);

        Should.Throw<DomainException>(() => account.Cancel("Erro")).Code.ShouldBe("transaction_has_payments");
    }

    [Fact]
    public void Canceled_account_refuses_payments()
    {
        var account = Account(100m);
        account.Cancel("Erro");

        Should.Throw<DomainException>(() => Pay(account, 10m)).Code.ShouldBe("transaction_canceled");
    }
}
