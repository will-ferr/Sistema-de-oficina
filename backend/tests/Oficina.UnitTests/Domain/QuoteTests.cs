using Oficina.Domain.Common;
using Oficina.Domain.WorkOrders;
using Shouldly;

namespace Oficina.UnitTests.Domain;

public class QuoteTests
{
    private static readonly DateTimeOffset Now = new(2026, 11, 19, 12, 0, 0, TimeSpan.Zero);
    private static readonly WorkOrderActor Staff = new(Guid.NewGuid(), "Ana", Now);

    private static WorkOrder QuotedOrder()
    {
        var order = new WorkOrder(Guid.NewGuid(), Guid.NewGuid(), 10_000, "Revisão", null, null, Staff);
        order.AddItem(WorkOrderItem.ForLabor(order.Id, "Mão de obra", 1, 200m, 0, null), Staff);
        order.IssueQuoteLink("HASH", Now.AddDays(7), Staff);
        return order;
    }

    [Fact]
    public void Customer_cannot_approve_after_the_link_expires()
    {
        var order = QuotedOrder();

        Should.Throw<DomainException>(() => order.ApproveByCustomer(Now.AddDays(8))).Code.ShouldBe("quote_expired");
    }

    [Fact]
    public void Quote_cannot_be_sent_without_items_or_after_approval()
    {
        var empty = new WorkOrder(Guid.NewGuid(), Guid.NewGuid(), 10_000, "Revisão", null, null, Staff);
        Should.Throw<DomainException>(() => empty.IssueQuoteLink("H", Now.AddDays(7), Staff)).Code.ShouldBe("items_required");

        var order = QuotedOrder();
        order.ApproveByCustomer(Now);
        Should.Throw<DomainException>(() => order.IssueQuoteLink("H2", Now.AddDays(7), Staff)).Code.ShouldBe("invalid_status");
    }

    [Fact]
    public void Rejection_requires_a_reason_and_closes_the_link()
    {
        var order = QuotedOrder();

        Should.Throw<DomainException>(() => order.RejectByCustomer(" ", Now)).Code.ShouldBe("reason_required");
        order.RejectByCustomer("Caro demais", Now);

        order.Status.ShouldBe(WorkOrderStatus.AwaitingApproval);
        Should.Throw<DomainException>(() => order.ApproveByCustomer(Now)).Code.ShouldBe("quote_unavailable");
    }

    [Fact]
    public void A_new_link_reopens_the_decision_after_a_rejection()
    {
        var order = QuotedOrder();
        order.RejectByCustomer("Caro demais", Now);

        order.IssueQuoteLink("HASH2", Now.AddDays(7), Staff);
        order.ApproveByCustomer(Now);

        order.Status.ShouldBe(WorkOrderStatus.Approved);
        order.CustomerRejectionReason.ShouldBeNull();
    }
}
