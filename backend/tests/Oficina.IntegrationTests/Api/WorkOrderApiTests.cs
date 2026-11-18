using System.Net;
using Oficina.Application.Auth;
using Oficina.Application.Catalog;
using Oficina.Application.Common;
using Oficina.Application.Customers;
using Oficina.Application.Inventory;
using Oficina.Application.Vehicles;
using Oficina.Application.WorkOrders;
using Oficina.Domain.Inventory;
using Oficina.Domain.Vehicles;
using Oficina.Domain.WorkOrders;
using Oficina.IntegrationTests.Infrastructure;
using Shouldly;

namespace Oficina.IntegrationTests.Api;

[Collection(ApiCollection.Name)]
public class WorkOrderApiTests(OficinaApiFactory factory)
{
    private sealed record Scenario(HttpClient Admin, CustomerDetails Customer, VehicleDetails Vehicle, ProductDto Product, WorkOrderDetails Order)
    {
        public string Url => $"/api/work-orders/{Order.Id}";
    }

    private async Task<Scenario> ScenarioAsync(decimal stock = 10)
    {
        var admin = await factory.CreateAdminClientAsync();
        var customer = await (await admin.PostJsonAsync("/api/customers", TestData.Customer())).ReadAsync<CustomerDetails>();
        var vehicle = await (await admin.PostJsonAsync("/api/vehicles", TestData.Vehicle(customer.Id, mileage: 50_000))).ReadAsync<VehicleDetails>();
        var category = (await (await admin.GetAsync("/api/categories?kind=Product")).ReadAsync<List<CategoryDto>>()).First();
        var product = await (await admin.PostJsonAsync("/api/products", new ProductInput(
            $"P-{Guid.NewGuid():N}"[..20], "Pastilha de freio", null, category.Id, null, null, "JG", 80m, 150m, 1m, true, stock))).ReadAsync<ProductDto>();
        var order = await (await admin.PostJsonAsync("/api/work-orders", new CreateWorkOrderRequest(
            customer.Id, vehicle.Id, 51_000, "Barulho ao frear", null, null))).ReadAsync<WorkOrderDetails>();
        return new Scenario(admin, customer, vehicle, product, order);
    }

    private static async Task<WorkOrderDetails> PostAsync(Scenario s, string path) =>
        await (await s.Admin.PostAsync($"{s.Url}/{path}", null)).ReadAsync<WorkOrderDetails>();

    private static async Task<WorkOrderDetails> AddPartAsync(Scenario s, decimal quantity = 2) =>
        await (await s.Admin.PostJsonAsync($"{s.Url}/items", new AddWorkOrderItemRequest(
            WorkOrderItemType.Product, null, s.Product.Id, null, quantity, null, 0, null))).ReadAsync<WorkOrderDetails>();

    private static async Task<WorkOrderDetails> AddLaborAsync(Scenario s, decimal price = 100) =>
        await (await s.Admin.PostJsonAsync($"{s.Url}/items", new AddWorkOrderItemRequest(
            WorkOrderItemType.Labor, null, null, "Mão de obra", 1, price, 0, null))).ReadAsync<WorkOrderDetails>();

    private static async Task<decimal> StockAsync(Scenario s) =>
        (await (await s.Admin.GetAsync($"/api/products/{s.Product.Id}")).ReadAsync<ProductDto>()).QuantityOnHand;

    private static async Task<List<StockMovementDto>> MovementsAsync(Scenario s) =>
        (await (await s.Admin.GetAsync($"/api/stock/movements?productId={s.Product.Id}&pageSize=100"))
            .ReadAsync<PagedResult<StockMovementDto>>()).Items.ToList();

    [Fact]
    public async Task Complete_flow_from_opening_to_delivery()
    {
        var s = await ScenarioAsync(stock: 10);
        s.Order.Number.ShouldBeGreaterThan(0);

        var service = (await (await s.Admin.GetAsync("/api/services?search=Troca de pastilhas")).ReadAsync<PagedResult<ServiceOfferingDto>>()).Items.Single();
        await (await s.Admin.PostJsonAsync($"{s.Url}/items", new AddWorkOrderItemRequest(
            WorkOrderItemType.Service, service.Id, null, null, 1, null, 0, null))).ReadAsync<WorkOrderDetails>();
        var withPart = await AddPartAsync(s, quantity: 2);
        withPart.Total.ShouldBe(service.DefaultPrice + 300m); // catalog prices, calculated by the backend

        await PostAsync(s, "approve");
        await PostAsync(s, "start");
        var part = withPart.Items.Single(i => i.Type == WorkOrderItemType.Product);
        var applied = await PostAsync(s, $"items/{part.Id}/apply");
        applied.Items.Single(i => i.Id == part.Id).StockStatus.ShouldBe(ItemStockStatus.Applied);
        (await StockAsync(s)).ShouldBe(8);

        await PostAsync(s, "complete");
        var delivered = await PostAsync(s, "deliver");

        delivered.Status.ShouldBe(WorkOrderStatus.Delivered);
        delivered.History.ShouldAllBe(h => h.UserName == "Administrador");
        delivered.History.ShouldContain(h => h.Description.Contains("150,00")); // Brazilian format, on any server locale
        (await StockAsync(s)).ShouldBe(8); // completing does not deduct again

        var history = await (await s.Admin.GetAsync($"/api/vehicles/{s.Vehicle.Id}/history")).ReadAsync<List<MaintenanceRecordDto>>();
        var record = history.ShouldHaveSingleItem();
        record.WorkOrderNumber.ShouldBe(s.Order.Number);
        record.Mileage.ShouldBe(51_000);
    }

    [Fact]
    public async Task Opening_updates_the_vehicle_mileage()
    {
        var s = await ScenarioAsync();

        (await (await s.Admin.GetAsync($"/api/vehicles/{s.Vehicle.Id}")).ReadAsync<VehicleDetails>()).CurrentMileage.ShouldBe(51_000);
    }

    [Fact]
    public async Task Vehicle_must_belong_to_the_customer()
    {
        var s = await ScenarioAsync();
        var other = await (await s.Admin.PostJsonAsync("/api/customers", TestData.Customer())).ReadAsync<CustomerDetails>();

        var response = await s.Admin.PostJsonAsync("/api/work-orders",
            new CreateWorkOrderRequest(other.Id, s.Vehicle.Id, 60_000, "Teste", null, null));

        await response.ShouldBeProblemAsync(422, "vehicle_customer_mismatch");
    }

    [Fact]
    public async Task Entry_mileage_cannot_be_lower_than_the_last_reading()
    {
        var s = await ScenarioAsync();

        var response = await s.Admin.PostJsonAsync("/api/work-orders",
            new CreateWorkOrderRequest(s.Customer.Id, s.Vehicle.Id, 40_000, "Teste", null, null));

        await response.ShouldBeProblemAsync(422, "mileage_decrease");
    }

    [Fact]
    public async Task Cannot_be_approved_without_items()
    {
        var s = await ScenarioAsync();

        await (await s.Admin.PostAsync($"{s.Url}/approve", null)).ShouldBeProblemAsync(422, "items_required");
    }

    [Fact]
    public async Task Completing_deducts_pending_parts_all_or_nothing()
    {
        var s = await ScenarioAsync(stock: 1);
        await AddPartAsync(s, quantity: 2);
        await PostAsync(s, "approve");
        await PostAsync(s, "start");

        await (await s.Admin.PostAsync($"{s.Url}/complete", null)).ShouldBeProblemAsync(422, "insufficient_stock");

        var order = await (await s.Admin.GetAsync(s.Url)).ReadAsync<WorkOrderDetails>();
        order.Status.ShouldBe(WorkOrderStatus.InProgress);
        order.Items.Single().StockStatus.ShouldBe(ItemStockStatus.Pending);
        (await StockAsync(s)).ShouldBe(1);
    }

    [Fact]
    public async Task Applying_the_same_part_simultaneously_deducts_only_once()
    {
        var s = await ScenarioAsync(stock: 10);
        var part = (await AddPartAsync(s, quantity: 2)).Items.Single();
        await PostAsync(s, "approve");
        await PostAsync(s, "start");

        var responses = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => s.Admin.PostAsync($"{s.Url}/items/{part.Id}/apply", null)));

        responses.Count(r => r.StatusCode == HttpStatusCode.OK).ShouldBe(1);
        responses.ShouldAllBe(r => (int)r.StatusCode < 500);
        (await StockAsync(s)).ShouldBe(8);
        (await MovementsAsync(s)).Count(m => m.Type == StockMovementType.WorkOrderExit).ShouldBe(1);
    }

    [Fact]
    public async Task Canceling_returns_applied_parts_to_stock()
    {
        var s = await ScenarioAsync(stock: 10);
        var part = (await AddPartAsync(s, quantity: 3)).Items.Single();
        await PostAsync(s, "approve");
        await PostAsync(s, "start");
        await PostAsync(s, $"items/{part.Id}/apply");

        var canceled = await (await s.Admin.PostJsonAsync($"{s.Url}/cancel", new ReasonRequest("Cliente desistiu"))).ReadAsync<WorkOrderDetails>();

        canceled.Status.ShouldBe(WorkOrderStatus.Canceled);
        canceled.Items.Single().StockStatus.ShouldBe(ItemStockStatus.Returned);
        (await StockAsync(s)).ShouldBe(10);
        (await MovementsAsync(s)).ShouldContain(m => m.Type == StockMovementType.WorkOrderReturn && m.Quantity == 3);
    }

    [Fact]
    public async Task Removing_an_applied_part_returns_it_to_stock()
    {
        var s = await ScenarioAsync(stock: 10);
        await AddLaborAsync(s);
        var part = (await AddPartAsync(s, quantity: 3)).Items.Single(i => i.Type == WorkOrderItemType.Product);
        await PostAsync(s, "approve");
        await PostAsync(s, "start");
        await PostAsync(s, $"items/{part.Id}/apply");
        (await StockAsync(s)).ShouldBe(7);

        var updated = await (await s.Admin.DeleteAsync($"{s.Url}/items/{part.Id}")).ReadAsync<WorkOrderDetails>();

        updated.Items.ShouldHaveSingleItem();
        updated.Total.ShouldBe(100m);
        (await StockAsync(s)).ShouldBe(10);
    }

    [Fact]
    public async Task Raising_the_value_after_approval_requires_new_approval()
    {
        var s = await ScenarioAsync();
        await AddLaborAsync(s, 100);
        await PostAsync(s, "approve");
        await PostAsync(s, "start");

        var updated = await AddLaborAsync(s, 50);

        updated.Status.ShouldBe(WorkOrderStatus.AwaitingApproval);
        updated.History.First().Description.ShouldContain("valor acima do aprovado");
    }

    [Fact]
    public async Task Delivered_order_cannot_be_changed()
    {
        var s = await ScenarioAsync();
        await AddLaborAsync(s);
        await PostAsync(s, "approve");
        await PostAsync(s, "start");
        await PostAsync(s, "complete");
        await PostAsync(s, "deliver");

        var response = await s.Admin.PostJsonAsync($"{s.Url}/items", new AddWorkOrderItemRequest(
            WorkOrderItemType.Labor, null, null, "Extra", 1, 10, 0, null));

        await response.ShouldBeProblemAsync(422, "work_order_locked");
    }

    [Fact]
    public async Task Service_for_cars_cannot_be_added_to_a_motorcycle()
    {
        var s = await ScenarioAsync();
        var bike = await (await s.Admin.PostJsonAsync("/api/vehicles", TestData.Vehicle(s.Customer.Id) with { Type = VehicleType.Motorcycle }))
            .ReadAsync<VehicleDetails>();
        var order = await (await s.Admin.PostJsonAsync("/api/work-orders", new CreateWorkOrderRequest(
            s.Customer.Id, bike.Id, 60_000, "Revisão", null, null))).ReadAsync<WorkOrderDetails>();
        var alignment = (await (await s.Admin.GetAsync("/api/services?search=Alinhamento")).ReadAsync<PagedResult<ServiceOfferingDto>>()).Items.Single();

        var response = await s.Admin.PostJsonAsync($"/api/work-orders/{order.Id}/items", new AddWorkOrderItemRequest(
            WorkOrderItemType.Service, alignment.Id, null, null, 1, null, 0, null));

        await response.ShouldBeProblemAsync(422, "service_not_applicable");
    }

    [Fact]
    public async Task Customer_with_open_order_cannot_be_deleted_but_history_survives_deletion()
    {
        var s = await ScenarioAsync();
        await AddLaborAsync(s);

        await (await s.Admin.DeleteAsync($"/api/customers/{s.Customer.Id}")).ShouldBeProblemAsync(422, "customer_has_open_work_orders");
        await (await s.Admin.DeleteAsync($"/api/vehicles/{s.Vehicle.Id}")).ShouldBeProblemAsync(422, "vehicle_has_open_work_orders");

        await PostAsync(s, "approve");
        await PostAsync(s, "start");
        await PostAsync(s, "complete");
        await PostAsync(s, "deliver");
        (await s.Admin.DeleteAsync($"/api/customers/{s.Customer.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        var order = await (await s.Admin.GetAsync(s.Url)).ReadAsync<WorkOrderDetails>();
        order.CustomerName.ShouldBe(s.Customer.Name);
        var list = await (await s.Admin.GetAsync($"/api/work-orders?customerId={s.Customer.Id}")).ReadAsync<PagedResult<WorkOrderListItem>>();
        list.Items.ShouldHaveSingleItem();
    }

    [Fact]
    public async Task Permissions_follow_each_role()
    {
        var s = await ScenarioAsync();
        await AddLaborAsync(s);
        var mechanic = await factory.CreateClientWithRoleAsync(Roles.Mechanic);
        var attendant = await factory.CreateClientWithRoleAsync(Roles.Attendant);
        var financial = await factory.CreateClientWithRoleAsync(Roles.Financial);

        await (await mechanic.PostAsync($"{s.Url}/approve", null)).ShouldBeProblemAsync(403);
        await (await mechanic.PostJsonAsync($"{s.Url}/items", new AddWorkOrderItemRequest(
            WorkOrderItemType.Labor, null, null, "x", 1, 1, 0, null))).ShouldBeProblemAsync(403);
        (await mechanic.PutJsonAsync($"{s.Url}/diagnosis", new DiagnosisRequest("Pastilhas gastas"))).StatusCode.ShouldBe(HttpStatusCode.OK);

        (await attendant.PostAsync($"{s.Url}/approve", null)).StatusCode.ShouldBe(HttpStatusCode.OK);
        await (await attendant.PostAsync($"{s.Url}/start", null)).ShouldBeProblemAsync(403);
        await (await attendant.PostJsonAsync($"{s.Url}/cancel", new ReasonRequest("x"))).ShouldBeProblemAsync(403);

        (await mechanic.PostAsync($"{s.Url}/start", null)).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await financial.GetAsync(s.Url)).StatusCode.ShouldBe(HttpStatusCode.OK);
        await (await financial.PutJsonAsync($"{s.Url}/diagnosis", new DiagnosisRequest("x"))).ShouldBeProblemAsync(403);
    }

    [Fact]
    public async Task External_maintenance_can_be_recorded_on_the_vehicle()
    {
        var s = await ScenarioAsync();

        (await s.Admin.PostJsonAsync($"/api/vehicles/{s.Vehicle.Id}/history",
            new MaintenanceRecordRequest(new DateOnly(2025, 6, 10), 45_000, "Troca de correia em outra oficina"))).EnsureSuccessStatusCode();

        var history = await (await s.Admin.GetAsync($"/api/vehicles/{s.Vehicle.Id}/history")).ReadAsync<List<MaintenanceRecordDto>>();
        history.ShouldHaveSingleItem().WorkOrderId.ShouldBeNull();
    }
}
