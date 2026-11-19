using System.Net;
using System.Text.Json;
using Oficina.Application.Auth;
using Oficina.Application.Customers;
using Oficina.Application.Finance;
using Oficina.Application.People;
using Oficina.Application.Reports;
using Oficina.Application.Vehicles;
using Oficina.Application.WorkOrders;
using Oficina.Domain.Finance;
using Oficina.Domain.People;
using Oficina.Domain.WorkOrders;
using Oficina.IntegrationTests.Infrastructure;
using Shouldly;

namespace Oficina.IntegrationTests.Api;

[Collection(ApiCollection.Name)]
public class ReportsApiTests(OficinaApiFactory factory)
{
    private static readonly DateOnly Today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(-3));
    private static string Period => $"from={Today.AddDays(-1):yyyy-MM-dd}&to={Today.AddDays(1):yyyy-MM-dd}";

    private sealed record Row(string Title, List<JsonElement[]> Rows);

    /// <summary>Delivers and invoices a real order, so the reports have data of their own to find.</summary>
    private async Task<(HttpClient Admin, string MechanicName, string ServiceName, string CustomerName)> DeliveredOrderAsync(decimal commission = 0)
    {
        var admin = await factory.CreateAdminClientAsync();
        var customer = await (await admin.PostJsonAsync("/api/customers", TestData.Customer())).ReadAsync<CustomerDetails>();
        var vehicle = await (await admin.PostJsonAsync("/api/vehicles", TestData.Vehicle(customer.Id))).ReadAsync<VehicleDetails>();
        var mechanicName = $"Mecânico {Guid.NewGuid():N}"[..24];
        var mechanic = await (await admin.PostJsonAsync("/api/employees", new EmployeeInput(mechanicName, TestData.Cpf(), "11988887777", null, "Mecânico", null,
            new DateOnly(2024, 1, 1), EmployeeStatus.Active, commission))).ReadAsync<EmployeeDto>();
        var order = await (await admin.PostJsonAsync("/api/work-orders", new CreateWorkOrderRequest(customer.Id, vehicle.Id, 60_000, "Revisão", null, null)))
            .ReadAsync<WorkOrderDetails>();
        var url = $"/api/work-orders/{order.Id}";
        var serviceName = $"Mão de obra {Guid.NewGuid():N}"[..28];
        (await admin.PostJsonAsync($"{url}/items", new AddWorkOrderItemRequest(WorkOrderItemType.Labor, null, null, serviceName, 1, 400m, 0, mechanic.Id))).EnsureSuccessStatusCode();
        foreach (var action in new[] { "approve", "start", "complete", "deliver" })
            (await admin.PostAsync($"{url}/{action}", null)).EnsureSuccessStatusCode();
        (await admin.PostJsonAsync($"{url}/invoice", new InvoiceWorkOrderRequest(1, Today, PaymentMethod.Pix))).EnsureSuccessStatusCode();
        return (admin, mechanicName, serviceName, customer.Name);
    }

    private static async Task<List<JsonElement[]>> RowsAsync(HttpClient client, string kind) =>
        (await (await client.GetAsync($"/api/reports/{kind}?{Period}")).ReadAsync<Row>()).Rows;

    [Theory]
    [InlineData("revenue")]
    [InlineData("top-services")]
    [InlineData("top-parts")]
    [InlineData("top-customers")]
    [InlineData("vehicles")]
    [InlineData("orders-by-status")]
    [InlineData("income-expense")]
    [InlineData("mechanics")]
    [InlineData("commissions")]
    [InlineData("maintenance")]
    public async Task Every_report_runs_and_exports_to_pdf_and_excel(string kind)
    {
        var (admin, _, _, _) = await DeliveredOrderAsync();

        (await admin.GetAsync($"/api/reports/{kind}?{Period}")).StatusCode.ShouldBe(HttpStatusCode.OK);

        var pdf = await admin.GetAsync($"/api/reports/{kind}/export?{Period}&format=pdf");
        pdf.StatusCode.ShouldBe(HttpStatusCode.OK);
        pdf.Content.Headers.ContentType!.MediaType.ShouldBe("application/pdf");
        (await pdf.Content.ReadAsByteArrayAsync()).Take(4).ShouldBe("%PDF"u8.ToArray());

        var xlsx = await admin.GetAsync($"/api/reports/{kind}/export?{Period}&format=xlsx");
        xlsx.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await xlsx.Content.ReadAsByteArrayAsync()).Take(2).ShouldBe("PK"u8.ToArray());
    }

    [Fact]
    public async Task Reports_contain_the_delivered_order()
    {
        var (admin, mechanicName, _, customerName) = await DeliveredOrderAsync();

        var mechanic = (await RowsAsync(admin, "mechanics")).Single(r => r[0].GetString() == mechanicName);
        mechanic[1].GetInt32().ShouldBe(1);
        mechanic[3].GetDecimal().ShouldBe(400m);

        var customer = (await RowsAsync(admin, "top-customers")).Single(r => r[0].GetString() == customerName);
        customer[2].GetDecimal().ShouldBe(400m);
    }

    [Fact]
    public async Task Commission_is_calculated_on_services_and_labor()
    {
        var (admin, mechanicName, _, _) = await DeliveredOrderAsync(commission: 12.5m);

        var row = (await RowsAsync(admin, "commissions")).Single(r => r[0].GetString() == mechanicName);

        row[2].GetDecimal().ShouldBe(400m);
        row[3].GetDecimal().ShouldBe(12.5m);
        row[4].GetDecimal().ShouldBe(50m);
    }

    [Fact]
    public async Task Dashboard_counts_activity_and_hides_money_from_mechanics()
    {
        var (admin, _, _, _) = await DeliveredOrderAsync();

        var full = await (await admin.GetAsync("/api/dashboard")).ReadAsync<DashboardDto>();
        full.CompletedOrders.ShouldBeGreaterThan(0);
        full.MonthRevenue.ShouldNotBeNull().ShouldBeGreaterThanOrEqualTo(400m);
        full.MonthlyResults!.Count.ShouldBe(12);
        full.RecentActivity.ShouldNotBeEmpty();

        var mechanic = await factory.CreateClientWithRoleAsync(Roles.Mechanic);
        var limited = await (await mechanic.GetAsync("/api/dashboard")).ReadAsync<DashboardDto>();
        limited.MonthRevenue.ShouldBeNull();
        limited.MonthlyResults.ShouldBeNull();
    }

    [Fact]
    public async Task Reports_require_permission_and_a_valid_period()
    {
        var admin = await factory.CreateAdminClientAsync();
        var mechanic = await factory.CreateClientWithRoleAsync(Roles.Mechanic);

        await (await mechanic.GetAsync($"/api/reports/revenue?{Period}")).ShouldBeProblemAsync(403);
        await (await admin.GetAsync("/api/reports/inexistente?from=2026-01-01&to=2026-01-31")).ShouldBeProblemAsync(404);
        await (await admin.GetAsync("/api/reports/revenue?from=2026-02-01&to=2026-01-01")).ShouldBeProblemAsync(422, "invalid_period");
    }
}
