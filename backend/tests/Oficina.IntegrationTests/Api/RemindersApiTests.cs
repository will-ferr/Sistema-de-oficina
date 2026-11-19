using Oficina.Application.Catalog;
using Oficina.Application.Common;
using Oficina.Application.Customers;
using Oficina.Application.Vehicles;
using Oficina.Application.WorkOrders;
using Oficina.Domain.Catalog;
using Oficina.Domain.WorkOrders;
using Oficina.IntegrationTests.Infrastructure;
using Shouldly;

namespace Oficina.IntegrationTests.Api;

[Collection(ApiCollection.Name)]
public class RemindersApiTests(OficinaApiFactory factory)
{
    /// <summary>A service every 5,000 km, delivered at 50,000 km; the vehicle then shows the given mileage.</summary>
    private async Task<(HttpClient Admin, VehicleDetails Vehicle, ServiceOfferingDto Service)> ServicedVehicleAsync(int mileageAfter)
    {
        var admin = await factory.CreateAdminClientAsync();
        var category = (await (await admin.GetAsync("/api/categories?kind=Service")).ReadAsync<List<CategoryDto>>()).First();
        var service = await (await admin.PostJsonAsync("/api/services", new ServiceOfferingInput(
            $"Troca de filtro {Guid.NewGuid():N}"[..30], null, category.Id, 50m, 20, ServiceApplicability.Both, true, 5_000, null)))
            .ReadAsync<ServiceOfferingDto>();

        var customer = await (await admin.PostJsonAsync("/api/customers", TestData.Customer())).ReadAsync<CustomerDetails>();
        var vehicleInput = TestData.Vehicle(customer.Id, mileage: 50_000);
        var vehicle = await (await admin.PostJsonAsync("/api/vehicles", vehicleInput)).ReadAsync<VehicleDetails>();
        var order = await (await admin.PostJsonAsync("/api/work-orders", new CreateWorkOrderRequest(customer.Id, vehicle.Id, 50_000, "Revisão", null, null)))
            .ReadAsync<WorkOrderDetails>();
        var url = $"/api/work-orders/{order.Id}";
        (await admin.PostJsonAsync($"{url}/items", new AddWorkOrderItemRequest(WorkOrderItemType.Service, service.Id, null, null, 1, null, 0, null))).EnsureSuccessStatusCode();
        foreach (var action in new[] { "approve", "start", "complete", "deliver" })
            (await admin.PostAsync($"{url}/{action}", null)).EnsureSuccessStatusCode();

        (await admin.PutJsonAsync($"/api/vehicles/{vehicle.Id}", vehicleInput with { CurrentMileage = mileageAfter })).EnsureSuccessStatusCode();
        return (admin, vehicle, service);
    }

    private static async Task<List<MaintenanceReminderDto>> RemindersAsync(HttpClient admin, Guid vehicleId) =>
        await (await admin.GetAsync($"/api/maintenance/reminders?vehicleId={vehicleId}")).ReadAsync<List<MaintenanceReminderDto>>();

    [Fact]
    public async Task Reminder_is_due_after_the_recommended_mileage()
    {
        var (admin, vehicle, service) = await ServicedVehicleAsync(mileageAfter: 55_200);

        var reminder = (await RemindersAsync(admin, vehicle.Id)).ShouldHaveSingleItem();

        reminder.ServiceOfferingId.ShouldBe(service.Id);
        reminder.Status.ShouldBe(ReminderStatus.Due);
        reminder.DueMileage.ShouldBe(55_000);
        reminder.LastMileage.ShouldBe(50_000);
    }

    [Fact]
    public async Task Reminder_is_soon_within_the_last_thousand_km()
    {
        var (admin, vehicle, _) = await ServicedVehicleAsync(mileageAfter: 54_200);

        (await RemindersAsync(admin, vehicle.Id)).ShouldHaveSingleItem().Status.ShouldBe(ReminderStatus.Soon);
    }

    [Fact]
    public async Task No_reminder_while_far_from_the_interval()
    {
        var (admin, vehicle, _) = await ServicedVehicleAsync(mileageAfter: 51_000);

        (await RemindersAsync(admin, vehicle.Id)).ShouldBeEmpty();
    }

    [Fact]
    public async Task Workshop_identification_is_available_to_logged_users()
    {
        var admin = await factory.CreateAdminClientAsync();

        var workshop = await (await admin.GetAsync("/api/workshop")).ReadAsync<WorkshopOptions>();

        workshop.Name.ShouldNotBeNullOrWhiteSpace();
    }
}
