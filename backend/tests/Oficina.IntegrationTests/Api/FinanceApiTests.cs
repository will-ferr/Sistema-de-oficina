using System.Net;
using Oficina.Application.Auth;
using Oficina.Application.Catalog;
using Oficina.Application.Common;
using Oficina.Application.Customers;
using Oficina.Application.Finance;
using Oficina.Application.Inventory;
using Oficina.Application.Vehicles;
using Oficina.Application.WorkOrders;
using Oficina.Domain.Finance;
using Oficina.Domain.WorkOrders;
using Oficina.IntegrationTests.Infrastructure;
using Shouldly;

namespace Oficina.IntegrationTests.Api;

/// <summary>The database is shared by the test classes, so these tests assert on their own records or on differences.</summary>
[Collection(ApiCollection.Name)]
public class FinanceApiTests(OficinaApiFactory factory)
{
    private static readonly DateOnly Today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(-3));

    private async Task<(HttpClient Admin, WorkOrderDetails Order)> CompletedOrderAsync(decimal labor = 300m)
    {
        var admin = await factory.CreateAdminClientAsync();
        var customer = await (await admin.PostJsonAsync("/api/customers", TestData.Customer())).ReadAsync<CustomerDetails>();
        var vehicle = await (await admin.PostJsonAsync("/api/vehicles", TestData.Vehicle(customer.Id))).ReadAsync<VehicleDetails>();
        var order = await (await admin.PostJsonAsync("/api/work-orders", new CreateWorkOrderRequest(customer.Id, vehicle.Id, 60_000, "Revisão", null, null)))
            .ReadAsync<WorkOrderDetails>();
        var url = $"/api/work-orders/{order.Id}";
        (await admin.PostJsonAsync($"{url}/items", new AddWorkOrderItemRequest(WorkOrderItemType.Labor, null, null, "Revisão", 1, labor, 0, null))).EnsureSuccessStatusCode();
        foreach (var action in new[] { "approve", "start", "complete" })
            (await admin.PostAsync($"{url}/{action}", null)).EnsureSuccessStatusCode();
        return (admin, await (await admin.GetAsync(url)).ReadAsync<WorkOrderDetails>());
    }

    private static async Task<List<TransactionListItem>> OrderTransactionsAsync(HttpClient admin, Guid orderId) =>
        (await (await admin.GetAsync($"/api/finance/transactions?workOrderId={orderId}")).ReadAsync<PagedResult<TransactionListItem>>()).Items.ToList();

    private static Task<HttpResponseMessage> InvoiceAsync(HttpClient admin, Guid orderId, int installments = 3, PaymentMethod? receive = null) =>
        admin.PostJsonAsync($"/api/work-orders/{orderId}/invoice", new InvoiceWorkOrderRequest(installments, Today, receive));

    private static async Task<FinancialSummary> SummaryAsync(HttpClient admin) =>
        await (await admin.GetAsync($"/api/finance/summary?from={Today:yyyy-MM-dd}&to={Today:yyyy-MM-dd}")).ReadAsync<FinancialSummary>();

    [Fact]
    public async Task Invoicing_creates_installments_linked_to_the_order()
    {
        var (admin, order) = await CompletedOrderAsync(100m);

        var invoiced = await (await InvoiceAsync(admin, order.Id)).ReadAsync<WorkOrderDetails>();

        invoiced.InvoicedAt.ShouldNotBeNull();
        var installments = await OrderTransactionsAsync(admin, order.Id);
        installments.Select(t => t.Amount).ShouldBe([33.33m, 33.33m, 33.34m]);
        installments.ShouldAllBe(t => t.Type == TransactionType.Receivable && t.WorkOrderNumber == order.Number);
    }

    [Fact]
    public async Task An_order_cannot_be_invoiced_twice_even_simultaneously()
    {
        var (admin, order) = await CompletedOrderAsync();

        var responses = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => InvoiceAsync(admin, order.Id, 1)));

        responses.Count(r => r.StatusCode == HttpStatusCode.OK).ShouldBe(1);
        responses.ShouldAllBe(r => (int)r.StatusCode < 500);
        (await OrderTransactionsAsync(admin, order.Id)).ShouldHaveSingleItem();
    }

    [Fact]
    public async Task Only_concluded_orders_can_be_invoiced()
    {
        var admin = await factory.CreateAdminClientAsync();
        var customer = await (await admin.PostJsonAsync("/api/customers", TestData.Customer())).ReadAsync<CustomerDetails>();
        var vehicle = await (await admin.PostJsonAsync("/api/vehicles", TestData.Vehicle(customer.Id))).ReadAsync<VehicleDetails>();
        var order = await (await admin.PostJsonAsync("/api/work-orders", new CreateWorkOrderRequest(customer.Id, vehicle.Id, 60_000, "x", null, null)))
            .ReadAsync<WorkOrderDetails>();
        (await admin.PostJsonAsync($"/api/work-orders/{order.Id}/items", new AddWorkOrderItemRequest(WorkOrderItemType.Labor, null, null, "x", 1, 10, 0, null))).EnsureSuccessStatusCode();

        await (await InvoiceAsync(admin, order.Id)).ShouldBeProblemAsync(422, "invalid_status");
    }

    [Fact]
    public async Task Invoice_without_payments_can_be_canceled_and_redone()
    {
        var (admin, order) = await CompletedOrderAsync();
        (await InvoiceAsync(admin, order.Id, 2)).EnsureSuccessStatusCode();

        var canceled = await (await admin.PostJsonAsync($"/api/work-orders/{order.Id}/invoice/cancel", new ReasonRequest("Parcelamento errado"))).ReadAsync<WorkOrderDetails>();

        canceled.InvoicedAt.ShouldBeNull();
        (await OrderTransactionsAsync(admin, order.Id)).ShouldAllBe(t => t.Status == TransactionStatus.Canceled);
        (await InvoiceAsync(admin, order.Id, 1)).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Invoice_with_money_received_cannot_be_canceled()
    {
        var (admin, order) = await CompletedOrderAsync();
        (await InvoiceAsync(admin, order.Id, 2, PaymentMethod.Pix)).EnsureSuccessStatusCode();

        var response = await admin.PostJsonAsync($"/api/work-orders/{order.Id}/invoice/cancel", new ReasonRequest("x"));

        await response.ShouldBeProblemAsync(422, "transaction_has_payments");
        (await (await admin.GetAsync($"/api/work-orders/{order.Id}")).ReadAsync<WorkOrderDetails>()).InvoicedAt.ShouldNotBeNull();
    }

    [Fact]
    public async Task Simultaneous_payments_never_exceed_the_amount()
    {
        var (admin, order) = await CompletedOrderAsync(100m);
        (await InvoiceAsync(admin, order.Id, 1)).EnsureSuccessStatusCode();
        var account = (await OrderTransactionsAsync(admin, order.Id)).Single();

        var responses = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => admin.PostJsonAsync(
            $"/api/finance/transactions/{account.Id}/payments", new RegisterPaymentRequest(100m, PaymentMethod.Cash, Today, null))));

        responses.Count(r => r.StatusCode == HttpStatusCode.OK).ShouldBe(1);
        responses.ShouldAllBe(r => (int)r.StatusCode < 500);
        var details = await (await admin.GetAsync($"/api/finance/transactions/{account.Id}")).ReadAsync<TransactionDetails>();
        details.Transaction.PaidAmount.ShouldBe(100m);
        details.Payments.ShouldHaveSingleItem();
    }

    [Fact]
    public async Task Summary_separates_forecast_approved_and_received()
    {
        var (admin, order) = await CompletedOrderAsync(500m);
        var before = await SummaryAsync(admin);

        (await InvoiceAsync(admin, order.Id, 1, PaymentMethod.Pix)).EnsureSuccessStatusCode();

        var after = await SummaryAsync(admin);
        (after.Received - before.Received).ShouldBe(500m);
        (before.Approved - after.Approved).ShouldBe(500m); // invoiced: no longer only "approved"
    }

    [Fact]
    public async Task Reversed_payment_leaves_the_cash_flow()
    {
        var (admin, order) = await CompletedOrderAsync(250m);
        (await InvoiceAsync(admin, order.Id, 1)).EnsureSuccessStatusCode();
        var account = (await OrderTransactionsAsync(admin, order.Id)).Single();
        var url = $"/api/finance/transactions/{account.Id}";
        var flowUrl = $"/api/finance/cash-flow?from={Today:yyyy-MM-dd}&to={Today:yyyy-MM-dd}";
        var initial = await (await admin.GetAsync(flowUrl)).ReadAsync<CashFlowReport>();

        var paid = await (await admin.PostJsonAsync($"{url}/payments", new RegisterPaymentRequest(250m, PaymentMethod.Pix, Today, null))).ReadAsync<TransactionDetails>();
        var afterPayment = await (await admin.GetAsync(flowUrl)).ReadAsync<CashFlowReport>();
        (afterPayment.ClosingBalance - initial.ClosingBalance).ShouldBe(250m);

        (await admin.PostJsonAsync($"{url}/payments/{paid.Payments[0].Id}/reverse", new ReasonRequest("Lançado errado"))).EnsureSuccessStatusCode();

        var afterReversal = await (await admin.GetAsync(flowUrl)).ReadAsync<CashFlowReport>();
        afterReversal.ClosingBalance.ShouldBe(initial.ClosingBalance);
    }

    [Fact]
    public async Task Payable_requires_an_expense_category_and_supports_installments()
    {
        var admin = await factory.CreateAdminClientAsync();
        var categories = await (await admin.GetAsync("/api/categories")).ReadAsync<List<CategoryDto>>();
        var revenue = categories.First(c => c.Kind == Oficina.Domain.Catalog.CategoryKind.Revenue);
        var expense = categories.First(c => c.Kind == Oficina.Domain.Catalog.CategoryKind.Expense);

        await (await admin.PostJsonAsync("/api/finance/transactions", new CreateTransactionRequest(
            TransactionType.Payable, revenue.Id, "Aluguel", 1000m, 1, Today, null, null, false))).ShouldBeProblemAsync(404);

        var created = await (await admin.PostJsonAsync("/api/finance/transactions", new CreateTransactionRequest(
            TransactionType.Payable, expense.Id, "Equipamento", 1000m, 4, Today, null, null, false))).ReadAsync<List<TransactionListItem>>();
        created.Count.ShouldBe(4);
        created.Sum(t => t.Amount).ShouldBe(1000m);
    }

    [Fact]
    public async Task Stock_purchase_enters_the_goods_and_creates_the_bill_together()
    {
        var admin = await factory.CreateAdminClientAsync();
        var categories = await (await admin.GetAsync("/api/categories")).ReadAsync<List<CategoryDto>>();
        var productCategory = categories.First(c => c.Kind == Oficina.Domain.Catalog.CategoryKind.Product);
        var expense = categories.First(c => c.Kind == Oficina.Domain.Catalog.CategoryKind.Expense);
        var name = $"Compra {Guid.NewGuid():N}";
        var product = await (await admin.PostJsonAsync("/api/products", new ProductInput(
            $"C-{Guid.NewGuid():N}"[..20], name, null, productCategory.Id, null, null, "UN", 10m, 20m, 0m, true))).ReadAsync<ProductDto>();

        (await admin.PostJsonAsync($"/api/products/{product.Id}/stock/purchase",
            new StockPurchaseRequest(5, 12.50m, null, "NF 123", expense.Id, Today, 1))).EnsureSuccessStatusCode();

        (await (await admin.GetAsync($"/api/products/{product.Id}")).ReadAsync<ProductDto>()).QuantityOnHand.ShouldBe(5);
        var bills = await (await admin.GetAsync($"/api/finance/transactions?type=Payable&search={name}")).ReadAsync<PagedResult<TransactionListItem>>();
        bills.Items.ShouldHaveSingleItem().Amount.ShouldBe(62.50m);
    }

    [Fact]
    public async Task Finance_is_restricted_by_role()
    {
        var mechanic = await factory.CreateClientWithRoleAsync(Roles.Mechanic);
        var financial = await factory.CreateClientWithRoleAsync(Roles.Financial);

        await (await mechanic.GetAsync("/api/finance/transactions")).ShouldBeProblemAsync(403);
        (await financial.GetAsync("/api/finance/transactions")).StatusCode.ShouldBe(HttpStatusCode.OK);
    }
}
