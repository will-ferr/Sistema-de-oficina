using Microsoft.AspNetCore.Mvc;
using Oficina.API.Authorization;
using Oficina.Application.Auth;
using Oficina.Application.Catalog;
using Oficina.Application.Common;
using Oficina.Application.Customers;
using Oficina.Application.People;
using Oficina.Application.Vehicles;
using Oficina.Domain.Catalog;

namespace Oficina.API.Controllers;

[ApiController]
[Route("api/customers")]
public sealed class CustomersController(CustomerService customers) : ControllerBase
{
    [HttpGet, HasPermission(Permissions.Customers.View)]
    public Task<PagedResult<CustomerListItem>> List([FromQuery] CustomerQuery query, CancellationToken ct) =>
        customers.ListAsync(query, ct);

    [HttpGet("{id:guid}"), HasPermission(Permissions.Customers.View)]
    public Task<CustomerDetails> Get(Guid id, CancellationToken ct) => customers.GetAsync(id, ct);

    [HttpPost, HasPermission(Permissions.Customers.Manage)]
    public async Task<ActionResult<CustomerDetails>> Create(CustomerInput input, CancellationToken ct)
    {
        var created = await customers.CreateAsync(input, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:guid}"), HasPermission(Permissions.Customers.Manage)]
    public Task<CustomerDetails> Update(Guid id, CustomerInput input, CancellationToken ct) => customers.UpdateAsync(id, input, ct);

    [HttpDelete("{id:guid}"), HasPermission(Permissions.Customers.Manage)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await customers.DeleteAsync(id, ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/vehicles")]
public sealed class VehiclesController(VehicleService vehicles) : ControllerBase
{
    [HttpGet, HasPermission(Permissions.Vehicles.View)]
    public Task<PagedResult<VehicleListItem>> List([FromQuery] VehicleQuery query, CancellationToken ct) =>
        vehicles.ListAsync(query, ct);

    [HttpGet("{id:guid}"), HasPermission(Permissions.Vehicles.View)]
    public Task<VehicleDetails> Get(Guid id, CancellationToken ct) => vehicles.GetAsync(id, ct);

    [HttpPost, HasPermission(Permissions.Vehicles.Manage)]
    public async Task<ActionResult<VehicleDetails>> Create(VehicleInput input, CancellationToken ct)
    {
        var created = await vehicles.CreateAsync(input, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:guid}"), HasPermission(Permissions.Vehicles.Manage)]
    public Task<VehicleDetails> Update(Guid id, VehicleInput input, CancellationToken ct) => vehicles.UpdateAsync(id, input, ct);

    [HttpDelete("{id:guid}"), HasPermission(Permissions.Vehicles.Manage)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await vehicles.DeleteAsync(id, ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/employees")]
public sealed class EmployeesController(EmployeeService employees) : ControllerBase
{
    [HttpGet, HasPermission(Permissions.Employees.View)]
    public Task<PagedResult<EmployeeDto>> List([FromQuery] EmployeeQuery query, CancellationToken ct) =>
        employees.ListAsync(query, ct);

    [HttpGet("{id:guid}"), HasPermission(Permissions.Employees.View)]
    public Task<EmployeeDto> Get(Guid id, CancellationToken ct) => employees.GetAsync(id, ct);

    [HttpPost, HasPermission(Permissions.Employees.Manage)]
    public async Task<ActionResult<EmployeeDto>> Create(EmployeeInput input, CancellationToken ct)
    {
        var created = await employees.CreateAsync(input, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:guid}"), HasPermission(Permissions.Employees.Manage)]
    public Task<EmployeeDto> Update(Guid id, EmployeeInput input, CancellationToken ct) => employees.UpdateAsync(id, input, ct);

    [HttpDelete("{id:guid}"), HasPermission(Permissions.Employees.Manage)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await employees.DeleteAsync(id, ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/suppliers")]
public sealed class SuppliersController(SupplierService suppliers) : ControllerBase
{
    [HttpGet, HasPermission(Permissions.Suppliers.View)]
    public Task<PagedResult<SupplierDto>> List([FromQuery] PageQuery query, CancellationToken ct) => suppliers.ListAsync(query, ct);

    [HttpGet("{id:guid}"), HasPermission(Permissions.Suppliers.View)]
    public Task<SupplierDto> Get(Guid id, CancellationToken ct) => suppliers.GetAsync(id, ct);

    [HttpPost, HasPermission(Permissions.Suppliers.Manage)]
    public async Task<ActionResult<SupplierDto>> Create(SupplierInput input, CancellationToken ct)
    {
        var created = await suppliers.CreateAsync(input, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:guid}"), HasPermission(Permissions.Suppliers.Manage)]
    public Task<SupplierDto> Update(Guid id, SupplierInput input, CancellationToken ct) => suppliers.UpdateAsync(id, input, ct);

    [HttpDelete("{id:guid}"), HasPermission(Permissions.Suppliers.Manage)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await suppliers.DeleteAsync(id, ct);
        return NoContent();
    }
}

/// <summary>Categories are read by every module (forms need them); only catalog managers change them.</summary>
[ApiController]
[Route("api/categories")]
public sealed class CategoriesController(CategoryService categories) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<CategoryDto>> List([FromQuery] CategoryKind? kind, CancellationToken ct) => categories.ListAsync(kind, ct);

    [HttpPost, HasPermission(Permissions.Catalog.Manage)]
    public async Task<ActionResult<CategoryDto>> Create(CategoryInput input, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await categories.CreateAsync(input, ct));

    [HttpPut("{id:guid}"), HasPermission(Permissions.Catalog.Manage)]
    public Task<CategoryDto> Rename(Guid id, CategoryInput input, CancellationToken ct) => categories.RenameAsync(id, input, ct);

    [HttpDelete("{id:guid}"), HasPermission(Permissions.Catalog.Manage)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await categories.DeleteAsync(id, ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/services")]
public sealed class ServiceOfferingsController(ServiceOfferingService services) : ControllerBase
{
    [HttpGet, HasPermission(Permissions.Catalog.View)]
    public Task<PagedResult<ServiceOfferingDto>> List([FromQuery] ServiceOfferingQuery query, CancellationToken ct) =>
        services.ListAsync(query, ct);

    [HttpGet("{id:guid}"), HasPermission(Permissions.Catalog.View)]
    public Task<ServiceOfferingDto> Get(Guid id, CancellationToken ct) => services.GetAsync(id, ct);

    [HttpPost, HasPermission(Permissions.Catalog.Manage)]
    public async Task<ActionResult<ServiceOfferingDto>> Create(ServiceOfferingInput input, CancellationToken ct)
    {
        var created = await services.CreateAsync(input, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:guid}"), HasPermission(Permissions.Catalog.Manage)]
    public Task<ServiceOfferingDto> Update(Guid id, ServiceOfferingInput input, CancellationToken ct) =>
        services.UpdateAsync(id, input, ct);

    [HttpDelete("{id:guid}"), HasPermission(Permissions.Catalog.Manage)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await services.DeleteAsync(id, ct);
        return NoContent();
    }
}
