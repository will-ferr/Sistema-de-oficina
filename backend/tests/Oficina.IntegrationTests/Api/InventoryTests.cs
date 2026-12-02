using System.Net;
using Oficina.Application.Auth;
using Oficina.Application.Catalog;
using Oficina.Application.Common;
using Oficina.Application.Inventory;
using Oficina.Domain.Inventory;
using Oficina.IntegrationTests.Infrastructure;
using Shouldly;

namespace Oficina.IntegrationTests.Api;

[Collection(ApiCollection.Name)]
public class InventoryTests(OficinaApiFactory factory)
{
    private async Task<ProductDto> NewProductAsync(HttpClient admin, decimal quantity = 10, decimal cost = 20, decimal minimum = 2)
    {
        var category = (await (await admin.GetAsync("/api/categories?kind=Product")).ReadAsync<List<CategoryDto>>()).First();
        var input = new ProductInput($"SKU-{Guid.NewGuid():N}"[..20], "Filtro de óleo", null, category.Id, "Tecfil", null, "UN",
            cost, 45m, minimum, true, quantity);
        return await (await admin.PostJsonAsync("/api/products", input)).ReadAsync<ProductDto>();
    }

    private static async Task<List<StockMovementDto>> MovementsAsync(HttpClient admin, Guid productId) =>
        (await (await admin.GetAsync($"/api/stock/movements?productId={productId}&pageSize=100"))
            .ReadAsync<PagedResult<StockMovementDto>>()).Items.ToList();

    [Fact]
    public async Task Lists_sort_by_the_requested_column_and_ignore_unknown_ones()
    {
        var admin = await factory.CreateAdminClientAsync();
        var category = (await (await admin.GetAsync("/api/categories?kind=Product")).ReadAsync<List<CategoryDto>>()).First();
        var tag = Guid.NewGuid().ToString("N")[..8];
        foreach (var (name, price) in new[] { ("B", 30m), ("A", 50m), ("C", 10m) })
        {
            var input = new ProductInput($"S{tag}{name}", $"Ordem {tag} {name}", null, category.Id, null, null, "UN", 5m, price, 0m, true, 1m);
            (await admin.PostJsonAsync("/api/products", input)).EnsureSuccessStatusCode();
        }

        async Task<string> Order(string sort) =>
            string.Join("", (await (await admin.GetAsync($"/api/products?search={tag}&sort={sort}")).ReadAsync<PagedResult<ProductDto>>())
                .Items.Select(p => p.Name[^1]));

        (await Order("-price")).ShouldBe("ABC");
        (await Order("price")).ShouldBe("CBA");
        (await Order("-name")).ShouldBe("CBA");
        (await Order("Name;DROP")).ShouldBe("ABC");
    }

    [Fact]
    public async Task Initial_quantity_generates_the_first_movement()
    {
        var admin = await factory.CreateAdminClientAsync();

        var product = await NewProductAsync(admin, quantity: 8);

        product.QuantityOnHand.ShouldBe(8);
        var movement = (await MovementsAsync(admin, product.Id)).ShouldHaveSingleItem();
        movement.Type.ShouldBe(StockMovementType.Entry);
        movement.BalanceAfter.ShouldBe(8);
        movement.UserName.ShouldBe("Administrador");
    }

    [Fact]
    public async Task Entry_recalculates_the_weighted_average_cost()
    {
        var admin = await factory.CreateAdminClientAsync();
        var product = await NewProductAsync(admin, quantity: 10, cost: 20);

        (await admin.PostJsonAsync($"/api/products/{product.Id}/stock/entry", new StockEntryRequest(10, 30, null, null))).EnsureSuccessStatusCode();

        var updated = await (await admin.GetAsync($"/api/products/{product.Id}")).ReadAsync<ProductDto>();
        updated.QuantityOnHand.ShouldBe(20);
        updated.CostPrice.ShouldBe(25);
    }

    [Fact]
    public async Task Exit_beyond_the_balance_is_refused_and_leaves_no_trace()
    {
        var admin = await factory.CreateAdminClientAsync();
        var product = await NewProductAsync(admin, quantity: 3);

        var response = await admin.PostJsonAsync($"/api/products/{product.Id}/stock/exit", new StockExitRequest(4, "Perda"));

        await response.ShouldBeProblemAsync(422, "insufficient_stock");
        (await MovementsAsync(admin, product.Id)).Count.ShouldBe(1);
    }

    [Fact]
    public async Task Simultaneous_exits_never_make_the_stock_negative()
    {
        var admin = await factory.CreateAdminClientAsync();
        var product = await NewProductAsync(admin, quantity: 10);

        var responses = await Task.WhenAll(Enumerable.Range(0, 25).Select(_ =>
            admin.PostJsonAsync($"/api/products/{product.Id}/stock/exit", new StockExitRequest(1, "Teste de concorrência"))));

        responses.Count(r => r.StatusCode == HttpStatusCode.OK).ShouldBe(10);
        responses.Count(r => r.StatusCode == HttpStatusCode.UnprocessableEntity).ShouldBe(15);

        var updated = await (await admin.GetAsync($"/api/products/{product.Id}")).ReadAsync<ProductDto>();
        updated.QuantityOnHand.ShouldBe(0);

        var movements = await MovementsAsync(admin, product.Id);
        movements.Count(m => m.Type == StockMovementType.Exit).ShouldBe(10);
        movements.Sum(m => m.Quantity).ShouldBe(0);
        movements.Where(m => m.Type == StockMovementType.Exit).Select(m => m.BalanceAfter).Distinct().Count().ShouldBe(10);
    }

    [Fact]
    public async Task Adjustment_records_the_difference()
    {
        var admin = await factory.CreateAdminClientAsync();
        var product = await NewProductAsync(admin, quantity: 10);

        var movement = await (await admin.PostJsonAsync($"/api/products/{product.Id}/stock/adjust", new StockAdjustRequest(7.5m, "Contagem")))
            .ReadAsync<StockMovementDto>();

        movement.Quantity.ShouldBe(-2.5m);
        movement.BalanceAfter.ShouldBe(7.5m);
    }

    [Fact]
    public async Task Low_stock_filter_finds_products_at_or_below_the_minimum()
    {
        var admin = await factory.CreateAdminClientAsync();
        var low = await NewProductAsync(admin, quantity: 2, minimum: 2);
        var ok = await NewProductAsync(admin, quantity: 3, minimum: 2);

        var list = await (await admin.GetAsync("/api/products?lowStock=true&pageSize=100")).ReadAsync<PagedResult<ProductDto>>();

        list.Items.ShouldContain(p => p.Id == low.Id);
        list.Items.ShouldNotContain(p => p.Id == ok.Id);
    }

    [Fact]
    public async Task Product_with_balance_cannot_be_deleted()
    {
        var admin = await factory.CreateAdminClientAsync();
        var product = await NewProductAsync(admin, quantity: 1);

        await (await admin.DeleteAsync($"/api/products/{product.Id}")).ShouldBeProblemAsync(422, "product_has_stock");
    }

    [Fact]
    public async Task Attendants_can_view_but_not_move_stock()
    {
        var admin = await factory.CreateAdminClientAsync();
        var product = await NewProductAsync(admin);
        var attendant = await factory.CreateClientWithRoleAsync(Roles.Attendant);

        (await attendant.GetAsync("/api/products")).StatusCode.ShouldBe(HttpStatusCode.OK);
        await (await attendant.PostJsonAsync($"/api/products/{product.Id}/stock/exit", new StockExitRequest(1, "x"))).ShouldBeProblemAsync(403);
    }
}
