using System.Net;
using Oficina.Application.Customers;
using Oficina.Application.People;
using Oficina.Application.Scheduling;
using Oficina.Application.Vehicles;
using Oficina.Application.WorkOrders;
using Oficina.Domain.People;
using Oficina.Domain.Scheduling;
using Oficina.Domain.WorkOrders;
using Oficina.IntegrationTests.Infrastructure;
using Shouldly;

namespace Oficina.IntegrationTests.Api;

[Collection(ApiCollection.Name)]
public class AppointmentApiTests(OficinaApiFactory factory)
{
    /// <summary>Each test books far in the future at a random day, so tests sharing the database never collide.</summary>
    private static DateTimeOffset Slot(int hour) =>
        new DateTimeOffset(2030, 1, 1, hour, 0, 0, TimeSpan.FromHours(-3)).AddDays(Random.Shared.Next(0, 3000));

    private async Task<(HttpClient Admin, CustomerDetails Customer, VehicleDetails Vehicle, EmployeeDto Mechanic)> SetupAsync()
    {
        var admin = await factory.CreateAdminClientAsync();
        var customer = await (await admin.PostJsonAsync("/api/customers", TestData.Customer())).ReadAsync<CustomerDetails>();
        var vehicle = await (await admin.PostJsonAsync("/api/vehicles", TestData.Vehicle(customer.Id, mileage: 30_000))).ReadAsync<VehicleDetails>();
        var mechanic = await (await admin.PostJsonAsync("/api/employees", new EmployeeInput($"Mecânico {Guid.NewGuid():N}"[..24], TestData.Cpf(),
            "11988887777", null, "Mecânico", null, new DateOnly(2024, 1, 1), EmployeeStatus.Active))).ReadAsync<EmployeeDto>();
        return (admin, customer, vehicle, mechanic);
    }

    private static AppointmentInput Booking(CustomerDetails c, VehicleDetails v, Guid? mechanic, DateTimeOffset start, int minutes = 60) =>
        new(c.Id, v.Id, mechanic, start, minutes, "Revisão dos 30 mil");

    [Fact]
    public async Task Same_mechanic_cannot_be_double_booked_but_back_to_back_is_fine()
    {
        var (admin, customer, vehicle, mechanic) = await SetupAsync();
        var start = Slot(9);
        (await admin.PostJsonAsync("/api/appointments", Booking(customer, vehicle, mechanic.Id, start, 60))).StatusCode.ShouldBe(HttpStatusCode.Created);

        await (await admin.PostJsonAsync("/api/appointments", Booking(customer, vehicle, mechanic.Id, start.AddMinutes(30), 60))).ShouldBeProblemAsync(409);
        (await admin.PostJsonAsync("/api/appointments", Booking(customer, vehicle, mechanic.Id, start.AddMinutes(60), 60))).StatusCode.ShouldBe(HttpStatusCode.Created);
        (await admin.PostJsonAsync("/api/appointments", Booking(customer, vehicle, null, start.AddMinutes(30), 60))).StatusCode.ShouldBe(HttpStatusCode.Created);
    }

    [Fact]
    public async Task Simultaneous_bookings_of_the_same_slot_are_stopped_by_the_database()
    {
        var (admin, customer, vehicle, mechanic) = await SetupAsync();
        var start = Slot(14);

        var responses = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ =>
            admin.PostJsonAsync("/api/appointments", Booking(customer, vehicle, mechanic.Id, start, 90))));

        responses.Count(r => r.StatusCode == HttpStatusCode.Created).ShouldBe(1);
        responses.ShouldAllBe(r => r.StatusCode == HttpStatusCode.Created || r.StatusCode == HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task Canceling_frees_the_slot()
    {
        var (admin, customer, vehicle, mechanic) = await SetupAsync();
        var start = Slot(10);
        var first = await (await admin.PostJsonAsync("/api/appointments", Booking(customer, vehicle, mechanic.Id, start))).ReadAsync<AppointmentDto>();

        (await admin.PostJsonAsync($"/api/appointments/{first.Id}/cancel", new ReasonRequest("Cliente remarcou"))).EnsureSuccessStatusCode();

        (await admin.PostJsonAsync("/api/appointments", Booking(customer, vehicle, mechanic.Id, start))).StatusCode.ShouldBe(HttpStatusCode.Created);
    }

    [Fact]
    public async Task Check_in_opens_the_work_order_once()
    {
        var (admin, customer, vehicle, mechanic) = await SetupAsync();
        var appointment = await (await admin.PostJsonAsync("/api/appointments", Booking(customer, vehicle, mechanic.Id, Slot(8)))).ReadAsync<AppointmentDto>();

        var order = await (await admin.PostJsonAsync($"/api/appointments/{appointment.Id}/check-in", new CheckInRequest(31_000, null))).ReadAsync<WorkOrderDetails>();

        order.Status.ShouldBe(WorkOrderStatus.AwaitingApproval);
        order.ReportedProblem.ShouldBe("Revisão dos 30 mil");
        order.EntryMileage.ShouldBe(31_000);
        var updated = await (await admin.GetAsync($"/api/appointments/{appointment.Id}")).ReadAsync<AppointmentDto>();
        updated.Status.ShouldBe(AppointmentStatus.CheckedIn);
        updated.WorkOrderId.ShouldBe(order.Id);

        await (await admin.PostJsonAsync($"/api/appointments/{appointment.Id}/check-in", new CheckInRequest(31_000, null))).ShouldBeProblemAsync(422, "appointment_closed");
    }

    [Fact]
    public async Task Vehicle_must_belong_to_the_customer_and_dates_cannot_be_in_the_past()
    {
        var (admin, customer, vehicle, _) = await SetupAsync();
        var other = await (await admin.PostJsonAsync("/api/customers", TestData.Customer())).ReadAsync<CustomerDetails>();

        await (await admin.PostJsonAsync("/api/appointments", Booking(other, vehicle, null, Slot(9)))).ShouldBeProblemAsync(422, "vehicle_customer_mismatch");
        await (await admin.PostJsonAsync("/api/appointments", Booking(customer, vehicle, null, DateTimeOffset.UtcNow.AddDays(-3))))
            .ShouldBeProblemAsync(422, "appointment_in_past");
    }

    [Fact]
    public async Task Lists_the_appointments_of_a_period()
    {
        var (admin, customer, vehicle, mechanic) = await SetupAsync();
        var start = Slot(11);
        (await admin.PostJsonAsync("/api/appointments", Booking(customer, vehicle, mechanic.Id, start))).EnsureSuccessStatusCode();
        var day = DateOnly.FromDateTime(start.ToOffset(TimeSpan.FromHours(-3)).DateTime);

        var list = await (await admin.GetAsync($"/api/appointments?from={day:yyyy-MM-dd}&to={day:yyyy-MM-dd}&mechanicId={mechanic.Id}"))
            .ReadAsync<List<AppointmentDto>>();

        var item = list.ShouldHaveSingleItem();
        item.MechanicName.ShouldBe(mechanic.Name);
        item.VehiclePlate.ShouldBe(vehicle.Plate);
        item.DurationMinutes.ShouldBe(60);
    }
}
