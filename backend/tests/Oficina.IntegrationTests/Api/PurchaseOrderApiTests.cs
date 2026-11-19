using Oficina.Application.Catalog;
using Oficina.Application.Common;
using Oficina.Application.Finance;
using Oficina.Application.Inventory;
using Oficina.Application.People;
using Oficina.Domain.Catalog;
using Oficina.Domain.Finance;
using Oficina.Domain.Inventory;
using Oficina.IntegrationTests.Infrastructure;
using Shouldly;

namespace Oficina.IntegrationTests.Api;

[Collection(ApiCollection.Name)]
public class PurchaseOrderApiTests(OficinaApiFactory factory)
{
    private async Task<(HttpClient Admin, SupplierDto Supplier, ProductDto Low, ProductDto Ok)> SetupAsync()
    {
        var admin = await factory.CreateAdminClientAsync();
        var supplier = await (await admin.PostJsonAsync("/api/suppliers",
            new SupplierInput($"Distribuidora {Guid.NewGuid():N}"[..28], null, "Carlos", "1133334444", null, null))).ReadAsync<SupplierDto>();
        var category = (await (await admin.GetAsync("/api/categories?kind=Product")).ReadAsync<List<CategoryDto>>()).First();

        async Task<ProductDto> Product(decimal quantity, decimal minimum) =>
            await (await admin.PostJsonAsync("/api/products", new ProductInput($"PC-{Guid.NewGuid():N}"[..20], $"Filtro {Guid.NewGuid():N}"[..20],
                null, category.Id, null, supplier.Id, "UN", 20m, 40m, minimum, true, quantity))).ReadAsync<ProductDto>();

        return (admin, supplier, await Product(1, 3), await Product(10, 3));
    }

    [Fact]
    public async Task Suggests_low_stock_products_of_the_supplier_refilled_to_twice_the_minimum()
    {
        var (admin, supplier, low, ok) = await SetupAsync();

        var suggestions = await (await admin.GetAsync($"/api/purchase-orders/suggestions?supplierId={supplier.Id}")).ReadAsync<List<PurchaseSuggestion>>();

        var suggestion = suggestions.ShouldHaveSingleItem();
        suggestion.ProductId.ShouldBe(low.Id);
        suggestion.SuggestedQuantity.ShouldBe(5); // 2 x 3 - 1
        suggestions.ShouldNotContain(s => s.ProductId == ok.Id);
    }

    [Fact]
    public async Task Receiving_enters_the_goods_and_creates_the_bill_in_one_step()
    {
        var (admin, supplier, low, _) = await SetupAsync();
        var expense = (await (await admin.GetAsync("/api/categories?kind=Expense")).ReadAsync<List<CategoryDto>>()).First();
        var order = await (await admin.PostJsonAsync("/api/purchase-orders", new PurchaseOrderInput(supplier.Id, null, null,
            [new PurchaseOrderItemInput(low.Id, 5, 22m)]))).ReadAsync<PurchaseOrderDetails>();
        (await admin.PostAsync($"/api/purchase-orders/{order.Id}/send", null)).EnsureSuccessStatusCode();
        var pdf = await admin.GetAsync($"/api/purchase-orders/{order.Id}/pdf");
        (await pdf.Content.ReadAsByteArrayAsync()).Take(4).ShouldBe("%PDF"u8.ToArray());

        var received = await (await admin.PostJsonAsync($"/api/purchase-orders/{order.Id}/receive", new ReceivePurchaseOrderRequest(
            [new PurchaseOrderItemInput(low.Id, 4, 22m)], expense.Id, DateOnly.FromDateTime(DateTime.UtcNow), 1))).ReadAsync<PurchaseOrderDetails>();

        received.Status.ShouldBe(PurchaseOrderStatus.Received);
        received.Items.Single().ReceivedQuantity.ShouldBe(4);
        (await (await admin.GetAsync($"/api/products/{low.Id}")).ReadAsync<ProductDto>()).QuantityOnHand.ShouldBe(5); // 1 + 4

        var bills = await (await admin.GetAsync($"/api/finance/transactions?type=Payable&search=PC-{order.Number:000000}"))
            .ReadAsync<PagedResult<TransactionListItem>>();
        var bill = bills.Items.ShouldHaveSingleItem();
        bill.Amount.ShouldBe(88m);
        bill.Type.ShouldBe(TransactionType.Payable);

        await (await admin.PostJsonAsync($"/api/purchase-orders/{order.Id}/receive", new ReceivePurchaseOrderRequest(
            [new PurchaseOrderItemInput(low.Id, 4, 22m)], null, null, 1))).ShouldBeProblemAsync(422, "invalid_status");
    }

    [Fact]
    public async Task Sent_orders_can_no_longer_be_edited()
    {
        var (admin, supplier, low, _) = await SetupAsync();
        var input = new PurchaseOrderInput(supplier.Id, null, null, [new PurchaseOrderItemInput(low.Id, 5, 22m)]);
        var order = await (await admin.PostJsonAsync("/api/purchase-orders", input)).ReadAsync<PurchaseOrderDetails>();

        var edited = await (await admin.PutJsonAsync($"/api/purchase-orders/{order.Id}", input with { Items = [new PurchaseOrderItemInput(low.Id, 8, 21m)] }))
            .ReadAsync<PurchaseOrderDetails>();
        edited.Items.Single().Quantity.ShouldBe(8);

        (await admin.PostAsync($"/api/purchase-orders/{order.Id}/send", null)).EnsureSuccessStatusCode();
        await (await admin.PutJsonAsync($"/api/purchase-orders/{order.Id}", input)).ShouldBeProblemAsync(422, "purchase_order_locked");
    }

    [Fact]
    public async Task Same_product_twice_is_refused()
    {
        var (admin, supplier, low, _) = await SetupAsync();

        var response = await admin.PostJsonAsync("/api/purchase-orders", new PurchaseOrderInput(supplier.Id, null, null,
            [new PurchaseOrderItemInput(low.Id, 1, 1m), new PurchaseOrderItemInput(low.Id, 2, 1m)]));

        await response.ShouldBeProblemAsync(422, "duplicate_product");
    }
}
