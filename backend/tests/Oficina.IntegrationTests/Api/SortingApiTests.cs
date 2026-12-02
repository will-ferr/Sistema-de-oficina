using System.Net;
using Oficina.IntegrationTests.Infrastructure;
using Shouldly;

namespace Oficina.IntegrationTests.Api;

/// <summary>Every sortable column of every list must translate to SQL, in both directions.</summary>
[Collection(ApiCollection.Name)]
public class SortingApiTests(OficinaApiFactory factory)
{
    public static TheoryData<string, string> Columns() => new()
    {
        { "/api/work-orders", "number" }, { "/api/work-orders", "customer" }, { "/api/work-orders", "vehicle" },
        { "/api/work-orders", "status" }, { "/api/work-orders", "createdAt" }, { "/api/work-orders", "expectedDeliveryAt" },
        { "/api/work-orders", "total" },
        { "/api/customers", "name" }, { "/api/customers", "vehicles" }, { "/api/customers", "createdAt" },
        { "/api/vehicles", "plate" }, { "/api/vehicles", "model" }, { "/api/vehicles", "customer" }, { "/api/vehicles", "mileage" },
        { "/api/finance/transactions", "dueDate" }, { "/api/finance/transactions", "description" },
        { "/api/finance/transactions", "amount" }, { "/api/finance/transactions", "remaining" }, { "/api/finance/transactions", "status" },
        { "/api/products", "name" }, { "/api/products", "category" }, { "/api/products", "quantity" }, { "/api/products", "minimum" },
        { "/api/products", "cost" }, { "/api/products", "price" },
        { "/api/purchase-orders", "number" }, { "/api/purchase-orders", "supplier" }, { "/api/purchase-orders", "status" },
        { "/api/purchase-orders", "expectedAt" }, { "/api/purchase-orders", "total" },
    };

    [Theory]
    [MemberData(nameof(Columns))]
    public async Task Every_sortable_column_works_in_both_directions(string path, string column)
    {
        var admin = await factory.CreateAdminClientAsync();

        (await admin.GetAsync($"{path}?sort={column}")).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await admin.GetAsync($"{path}?sort=-{column}")).StatusCode.ShouldBe(HttpStatusCode.OK);
    }
}
