using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Oficina.Application.Auth;
using Oficina.Application.Catalog;
using Oficina.Application.Common;
using Oficina.Application.Customers;
using Oficina.Application.People;
using Oficina.Application.Vehicles;
using Oficina.Domain.Catalog;
using Oficina.Domain.People;
using Oficina.Domain.Vehicles;
using Oficina.Infrastructure.Persistence;
using Oficina.IntegrationTests.Infrastructure;
using Shouldly;

namespace Oficina.IntegrationTests.Api;

[Collection(ApiCollection.Name)]
public class CustomerTests(OficinaApiFactory factory)
{
    [Fact]
    public async Task Creates_a_customer_and_masks_the_document_in_listings()
    {
        var admin = await factory.CreateAdminClientAsync();
        var input = TestData.Customer(name: "Maria Oliveira Teste");

        var created = await (await admin.PostJsonAsync("/api/customers", input)).ReadAsync<CustomerDetails>();

        created.Document.ShouldBe(input.Document);
        created.Address!.City.ShouldBe("São Paulo");

        var list = await (await admin.GetAsync($"/api/customers?search={input.Document}")).ReadAsync<PagedResult<CustomerListItem>>();
        var item = list.Items.ShouldHaveSingleItem();
        item.Name.ShouldBe("Maria Oliveira Teste");
        item.DocumentMasked.ShouldContain("***");
        item.DocumentMasked.ShouldNotContain(input.Document[3..9]);
    }

    [Fact]
    public async Task Rejects_invalid_cpf_with_a_field_error()
    {
        var admin = await factory.CreateAdminClientAsync();

        var response = await admin.PostJsonAsync("/api/customers", TestData.Customer(cpf: "123.456.789-00"));

        await response.ShouldBeProblemAsync(400, "validation_error");
        (await response.ProblemAsync()).GetProperty("errors").GetProperty("document")[0].GetString().ShouldBe("CPF inválido.");
    }

    [Fact]
    public async Task Rejects_duplicate_documents()
    {
        var admin = await factory.CreateAdminClientAsync();
        var input = TestData.Customer();
        (await admin.PostJsonAsync("/api/customers", input)).EnsureSuccessStatusCode();

        var response = await admin.PostJsonAsync("/api/customers", input with { Name = "Outro nome" });

        await response.ShouldBeProblemAsync(409, "conflict");
    }

    [Fact]
    public async Task Delete_is_logical_audited_and_hides_the_customer_vehicles()
    {
        var admin = await factory.CreateAdminClientAsync();
        var input = TestData.Customer();
        var customer = await (await admin.PostJsonAsync("/api/customers", input)).ReadAsync<CustomerDetails>();
        var vehicle = await (await admin.PostJsonAsync("/api/vehicles", TestData.Vehicle(customer.Id))).ReadAsync<VehicleDetails>();

        (await admin.DeleteAsync($"/api/customers/{customer.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        (await admin.GetAsync($"/api/customers/{customer.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await admin.GetAsync($"/api/vehicles/{vehicle.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        // The rows are still there, flagged and audited.
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var stored = await db.Customers.IgnoreQueryFilters().SingleAsync(c => c.Id == customer.Id);
        stored.IsDeleted.ShouldBeTrue();
        stored.DeletedBy.ShouldNotBeNull();
        stored.CreatedBy.ShouldBe(stored.DeletedBy);
        (await db.Vehicles.IgnoreQueryFilters().SingleAsync(v => v.Id == vehicle.Id)).IsDeleted.ShouldBeTrue();

        // A removed customer does not block registering the same document again.
        (await admin.PostJsonAsync("/api/customers", input)).StatusCode.ShouldBe(HttpStatusCode.Created);
    }

    [Fact]
    public async Task Full_document_is_shown_only_to_those_who_manage_customers()
    {
        var admin = await factory.CreateAdminClientAsync();
        var input = TestData.Customer();
        var customer = await (await admin.PostJsonAsync("/api/customers", input)).ReadAsync<CustomerDetails>();
        var mechanic = await factory.CreateClientWithRoleAsync(Roles.Mechanic);

        var seen = await (await mechanic.GetAsync($"/api/customers/{customer.Id}")).ReadAsync<CustomerDetails>();

        seen.Document.ShouldContain("***");
        seen.Document.ShouldNotBe(input.Document);
        (await (await admin.GetAsync($"/api/customers/{customer.Id}")).ReadAsync<CustomerDetails>()).Document.ShouldBe(input.Document);
    }

    [Fact]
    public async Task Mechanics_can_view_but_not_change_customers()
    {
        var mechanic = await factory.CreateClientWithRoleAsync(Roles.Mechanic);

        (await mechanic.GetAsync("/api/customers")).StatusCode.ShouldBe(HttpStatusCode.OK);
        await (await mechanic.PostJsonAsync("/api/customers", TestData.Customer())).ShouldBeProblemAsync(403);
    }
}

[Collection(ApiCollection.Name)]
public class VehicleTests(OficinaApiFactory factory)
{
    private async Task<(HttpClient Admin, CustomerDetails Customer)> SetupAsync()
    {
        var admin = await factory.CreateAdminClientAsync();
        var customer = await (await admin.PostJsonAsync("/api/customers", TestData.Customer())).ReadAsync<CustomerDetails>();
        return (admin, customer);
    }

    [Fact]
    public async Task Normalizes_the_plate_and_lists_the_vehicle_under_its_customer()
    {
        var (admin, customer) = await SetupAsync();
        var plate = TestData.Plate();
        var formatted = $"{plate[..3].ToLowerInvariant()}-{plate[3..]}";

        var vehicle = await (await admin.PostJsonAsync("/api/vehicles", TestData.Vehicle(customer.Id, formatted))).ReadAsync<VehicleDetails>();

        vehicle.Plate.ShouldBe(plate);
        vehicle.CustomerName.ShouldBe(customer.Name);
        var details = await (await admin.GetAsync($"/api/customers/{customer.Id}")).ReadAsync<CustomerDetails>();
        details.Vehicles.ShouldHaveSingleItem().Plate.ShouldBe(plate);
    }

    [Fact]
    public async Task Rejects_a_plate_that_is_already_registered()
    {
        var (admin, customer) = await SetupAsync();
        var input = TestData.Vehicle(customer.Id);
        (await admin.PostJsonAsync("/api/vehicles", input)).EnsureSuccessStatusCode();

        await (await admin.PostJsonAsync("/api/vehicles", input)).ShouldBeProblemAsync(409);
    }

    [Fact]
    public async Task Rejects_lowering_the_mileage()
    {
        var (admin, customer) = await SetupAsync();
        var input = TestData.Vehicle(customer.Id, mileage: 60_000);
        var vehicle = await (await admin.PostJsonAsync("/api/vehicles", input)).ReadAsync<VehicleDetails>();

        var response = await admin.PutJsonAsync($"/api/vehicles/{vehicle.Id}", input with { CurrentMileage = 59_000 });

        await response.ShouldBeProblemAsync(422, "mileage_decrease");
    }

    [Fact]
    public async Task Transfers_a_vehicle_to_another_customer()
    {
        var (admin, customer) = await SetupAsync();
        var buyer = await (await admin.PostJsonAsync("/api/customers", TestData.Customer())).ReadAsync<CustomerDetails>();
        var input = TestData.Vehicle(customer.Id);
        var vehicle = await (await admin.PostJsonAsync("/api/vehicles", input)).ReadAsync<VehicleDetails>();

        var updated = await (await admin.PutJsonAsync($"/api/vehicles/{vehicle.Id}", input with { CustomerId = buyer.Id }))
            .ReadAsync<VehicleDetails>();

        updated.CustomerId.ShouldBe(buyer.Id);
    }

    [Fact]
    public async Task Requires_an_existing_customer()
    {
        var admin = await factory.CreateAdminClientAsync();

        await (await admin.PostJsonAsync("/api/vehicles", TestData.Vehicle(Guid.NewGuid()))).ShouldBeProblemAsync(404);
    }
}

[Collection(ApiCollection.Name)]
public class CatalogAndPeopleTests(OficinaApiFactory factory)
{
    [Fact]
    public async Task Seeds_the_example_services_of_the_specification()
    {
        var admin = await factory.CreateAdminClientAsync();

        var services = await (await admin.GetAsync("/api/services?search=Troca de óleo")).ReadAsync<PagedResult<ServiceOfferingDto>>();

        var oilChange = services.Items.ShouldHaveSingleItem();
        oilChange.CategoryName.ShouldBe("Manutenção preventiva");
        oilChange.Applicability.ShouldBe(ServiceApplicability.Both);
    }

    [Fact]
    public async Task Service_must_use_a_service_category()
    {
        var admin = await factory.CreateAdminClientAsync();
        var productCategory = (await (await admin.GetAsync("/api/categories?kind=Product")).ReadAsync<List<CategoryDto>>()).First();

        var response = await admin.PostJsonAsync("/api/services", new ServiceOfferingInput(
            $"Serviço {Guid.NewGuid():N}", null, productCategory.Id, 100m, 30, ServiceApplicability.Car, true));

        await response.ShouldBeProblemAsync(404);
    }

    [Fact]
    public async Task A_category_in_use_cannot_be_removed()
    {
        var admin = await factory.CreateAdminClientAsync();
        var category = await (await admin.PostJsonAsync("/api/categories", new CategoryInput(CategoryKind.Service, $"Cat {Guid.NewGuid():N}")))
            .ReadAsync<CategoryDto>();
        (await admin.PostJsonAsync("/api/services", new ServiceOfferingInput(
            $"Serviço {Guid.NewGuid():N}", null, category.Id, 100m, 30, ServiceApplicability.Car, true))).EnsureSuccessStatusCode();

        await (await admin.DeleteAsync($"/api/categories/{category.Id}")).ShouldBeProblemAsync(409, "in_use");
    }

    [Fact]
    public async Task Employees_require_valid_unique_cpf()
    {
        var admin = await factory.CreateAdminClientAsync();
        var input = new EmployeeInput("Carlos Mecânico", TestData.Cpf(), "11988887777", null, "Mecânico", "Motores",
            new DateOnly(2024, 3, 1), EmployeeStatus.Active);

        (await admin.PostJsonAsync("/api/employees", input)).StatusCode.ShouldBe(HttpStatusCode.Created);
        await (await admin.PostJsonAsync("/api/employees", input)).ShouldBeProblemAsync(409);
        await (await admin.PostJsonAsync("/api/employees", input with { Cpf = "000.000.000-00" })).ShouldBeProblemAsync(400);
    }

    [Fact]
    public async Task Suppliers_accept_cnpj()
    {
        var admin = await factory.CreateAdminClientAsync();
        var cnpj = TestData.Cnpj();

        var supplier = await (await admin.PostJsonAsync("/api/suppliers",
            new SupplierInput("Auto Peças Teste", cnpj, "Pedro", "1133334444", "vendas@pecas.local", null))).ReadAsync<SupplierDto>();

        supplier.Document.ShouldBe(cnpj);
    }
}
