using Oficina.Domain.Common;
using Oficina.Domain.WorkOrders;
using Shouldly;

namespace Oficina.UnitTests.Domain;

public class WorkOrderTests
{
    private static readonly WorkOrderActor Actor = new(Guid.NewGuid(), "Ana", DateTimeOffset.UtcNow);

    private static WorkOrder NewOrder() =>
        new(Guid.NewGuid(), Guid.NewGuid(), 50_000, "Barulho no freio", null, null, Actor);

    private static WorkOrderItem Labor(WorkOrder order, decimal price = 100m) =>
        WorkOrderItem.ForLabor(order.Id, "Mão de obra", 1, price, 0, null);

    private static WorkOrderItem Part(WorkOrder order, decimal quantity = 2, decimal price = 50m) =>
        WorkOrderItem.ForProduct(order.Id, Guid.NewGuid(), "Pastilha", quantity, price, 0, 30m);

    private static WorkOrder InProgressOrder(decimal laborPrice = 100m)
    {
        var order = NewOrder();
        order.AddItem(Labor(order, laborPrice), Actor);
        order.Approve(Actor);
        order.Start(Actor);
        return order;
    }

    [Fact]
    public void New_order_awaits_approval_and_logs_who_opened_it()
    {
        var order = NewOrder();

        order.Status.ShouldBe(WorkOrderStatus.AwaitingApproval);
        var entry = order.History.ShouldHaveSingleItem();
        entry.Type.ShouldBe(WorkOrderEventType.Created);
        entry.UserName.ShouldBe("Ana");
    }

    [Fact]
    public void Totals_are_calculated_from_the_items_and_the_discount()
    {
        var order = NewOrder();
        order.AddItem(Labor(order, 100m), Actor);
        order.AddItem(WorkOrderItem.ForProduct(order.Id, Guid.NewGuid(), "Óleo", 4.5m, 39.90m, 10m, 25m), Actor);

        order.UpdateDetails("Barulho no freio", null, null, 20m, Actor);

        order.Subtotal.ShouldBe(269.55m); // 100 + (4.5 x 39.90 = 179.55) - 10
        order.Discount.ShouldBe(20m);
        order.Total.ShouldBe(249.55m);
    }

    [Fact]
    public void Discount_cannot_exceed_the_subtotal()
    {
        var order = NewOrder();
        order.AddItem(Labor(order, 100m), Actor);

        Should.Throw<DomainException>(() => order.UpdateDetails("x", null, null, 100.01m, Actor)).Code.ShouldBe("invalid_discount");
    }

    [Fact]
    public void Removing_items_never_leaves_a_negative_total()
    {
        var order = NewOrder();
        var item = order.AddItem(Labor(order, 100m), Actor);
        order.AddItem(Labor(order, 10m), Actor);
        order.UpdateDetails("x", null, null, 50m, Actor);

        order.RemoveItem(item.Id, Actor);

        order.Discount.ShouldBe(10m);
        order.Total.ShouldBe(0m);
    }

    [Fact]
    public void Cannot_be_approved_without_items()
    {
        Should.Throw<DomainException>(() => NewOrder().Approve(Actor)).Code.ShouldBe("items_required");
    }

    [Fact]
    public void Follows_the_full_happy_path()
    {
        var order = InProgressOrder();

        order.WaitForParts(Actor);
        order.Start(Actor);
        order.Complete(Actor);
        order.Deliver(Actor);

        order.Status.ShouldBe(WorkOrderStatus.Delivered);
        order.ApprovedAt.ShouldNotBeNull();
        order.CompletedAt.ShouldNotBeNull();
        order.DeliveredAt.ShouldNotBeNull();
        order.History.Select(h => h.Sequence).ShouldBeInOrder();
    }

    [Fact]
    public void Invalid_transitions_are_refused()
    {
        var order = NewOrder();

        Should.Throw<DomainException>(() => order.Start(Actor)).Code.ShouldBe("invalid_status_transition");
        Should.Throw<DomainException>(() => order.Complete(Actor)).Code.ShouldBe("invalid_status_transition");
        Should.Throw<DomainException>(() => order.Deliver(Actor)).Code.ShouldBe("invalid_status_transition");
    }

    [Fact]
    public void Delivered_order_is_locked()
    {
        var order = InProgressOrder();
        order.Complete(Actor);
        order.Deliver(Actor);

        Should.Throw<DomainException>(() => order.AddItem(Labor(order), Actor)).Code.ShouldBe("work_order_locked");
        Should.Throw<DomainException>(() => order.UpdateDetails("x", null, null, 0, Actor)).Code.ShouldBe("work_order_locked");
        Should.Throw<DomainException>(() => order.SetDiagnosis("x", Actor)).Code.ShouldBe("work_order_locked");
        Should.Throw<DomainException>(() => order.Cancel("x", Actor)).Code.ShouldBe("invalid_status_transition");
    }

    [Fact]
    public void Canceled_order_is_final_and_requires_a_reason()
    {
        var order = NewOrder();

        Should.Throw<DomainException>(() => order.Cancel(" ", Actor)).Code.ShouldBe("reason_required");
        order.Cancel("Cliente desistiu", Actor);

        order.CancelReason.ShouldBe("Cliente desistiu");
        Should.Throw<DomainException>(() => order.Approve(Actor));
    }

    [Fact]
    public void Raising_the_value_after_approval_requires_a_new_approval()
    {
        var order = InProgressOrder(100m);

        order.AddItem(Labor(order, 50m), Actor);

        order.Status.ShouldBe(WorkOrderStatus.AwaitingApproval);
        order.ApprovedAt.ShouldBeNull();
        order.Approve(Actor);
        order.ApprovedTotal.ShouldBe(150m);
    }

    [Fact]
    public void Lowering_the_value_after_approval_keeps_the_status()
    {
        var order = InProgressOrder(100m);
        var item = order.Items.Single();

        order.UpdateItem(item.Id, item.Description, 1, 80m, 0, null, Actor);

        order.Status.ShouldBe(WorkOrderStatus.InProgress);
        order.Total.ShouldBe(80m);
    }

    [Fact]
    public void Parts_can_only_be_applied_during_execution_and_only_once()
    {
        var order = NewOrder();
        var part = order.AddItem(Part(order), Actor);
        Should.Throw<DomainException>(() => order.ApplyPart(part.Id, Actor)).Code.ShouldBe("invalid_status");

        order.Approve(Actor);
        order.Start(Actor);
        order.ApplyPart(part.Id, Actor);

        part.StockStatus.ShouldBe(ItemStockStatus.Applied);
        Should.Throw<DomainException>(() => order.ApplyPart(part.Id, Actor)).Code.ShouldBe("item_already_applied");
    }

    [Fact]
    public void Applied_part_cannot_change_quantity()
    {
        var order = NewOrder();
        var part = order.AddItem(Part(order, quantity: 2), Actor);
        order.Approve(Actor);
        order.Start(Actor);
        order.ApplyPart(part.Id, Actor);

        Should.Throw<DomainException>(() => order.UpdateItem(part.Id, part.Description, 1, part.UnitPrice, 0, null, Actor))
            .Code.ShouldBe("item_already_applied");
    }

    [Fact]
    public void Cannot_complete_with_parts_pending()
    {
        var order = NewOrder();
        order.AddItem(Part(order), Actor);
        order.Approve(Actor);
        order.Start(Actor);

        Should.Throw<DomainException>(() => order.Complete(Actor)).Code.ShouldBe("parts_pending");
    }

    [Fact]
    public void Invoiced_order_cannot_be_reopened()
    {
        var order = InProgressOrder();
        order.Complete(Actor);
        order.MarkInvoiced(2, Actor);

        Should.Throw<DomainException>(() => order.Reopen("Retrabalho", Actor)).Code.ShouldBe("already_invoiced");
        Should.Throw<DomainException>(() => order.MarkInvoiced(1, Actor)).Code.ShouldBe("already_invoiced");
    }

    [Fact]
    public void Completed_order_can_be_reopened()
    {
        var order = InProgressOrder();
        order.Complete(Actor);

        order.Reopen("Retrabalho", Actor);

        order.Status.ShouldBe(WorkOrderStatus.InProgress);
        order.CompletedAt.ShouldBeNull();
    }
}
