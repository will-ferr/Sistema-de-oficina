using System.Net;
using System.Net.Http.Headers;
using Oficina.Application.Customers;
using Oficina.Application.Vehicles;
using Oficina.Application.WorkOrders;
using Oficina.Domain.WorkOrders;
using Oficina.IntegrationTests.Infrastructure;
using Shouldly;

namespace Oficina.IntegrationTests.Api;

[Collection(ApiCollection.Name)]
public class IntakeApiTests(OficinaApiFactory factory)
{
    /// <summary>A real 1x1 PNG.</summary>
    private static readonly byte[] Png = Convert.FromBase64String(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");

    private async Task<(HttpClient Admin, WorkOrderDetails Order)> OrderAsync()
    {
        var admin = await factory.CreateAdminClientAsync();
        var customer = await (await admin.PostJsonAsync("/api/customers", TestData.Customer())).ReadAsync<CustomerDetails>();
        var vehicle = await (await admin.PostJsonAsync("/api/vehicles", TestData.Vehicle(customer.Id))).ReadAsync<VehicleDetails>();
        var order = await (await admin.PostJsonAsync("/api/work-orders", new CreateWorkOrderRequest(customer.Id, vehicle.Id, 60_000, "Revisão", null, null)))
            .ReadAsync<WorkOrderDetails>();
        return (admin, order);
    }

    private static Task<HttpResponseMessage> UploadAsync(HttpClient client, Guid orderId, byte[] bytes, string fileName, string declaredType)
    {
        var content = new MultipartFormDataContent();
        var file = new ByteArrayContent(bytes);
        file.Headers.ContentType = new MediaTypeHeaderValue(declaredType);
        content.Add(file, "file", fileName);
        content.Add(new StringContent("Risco na porta traseira"), "caption");
        return client.PostAsync($"/api/work-orders/{orderId}/photos", content);
    }

    [Fact]
    public async Task Photos_are_stored_listed_and_served_with_the_detected_type()
    {
        var (admin, order) = await OrderAsync();

        // The name and declared type lie; the content (PNG signature) decides.
        var photo = await (await UploadAsync(admin, order.Id, Png, "../../etc/passwd.jpg", "image/jpeg")).ReadAsync<PhotoDto>();

        photo.ContentType.ShouldBe("image/png");
        photo.Caption.ShouldBe("Risco na porta traseira");
        (await (await admin.GetAsync($"/api/work-orders/{order.Id}/photos")).ReadAsync<List<PhotoDto>>()).ShouldHaveSingleItem();

        var file = await admin.GetAsync($"/api/work-orders/{order.Id}/photos/{photo.Id}");
        file.Content.Headers.ContentType!.MediaType.ShouldBe("image/png");
        (await file.Content.ReadAsByteArrayAsync()).ShouldBe(Png);

        (await admin.DeleteAsync($"/api/work-orders/{order.Id}/photos/{photo.Id}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await admin.GetAsync($"/api/work-orders/{order.Id}/photos/{photo.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Files_that_are_not_images_are_refused()
    {
        var (admin, order) = await OrderAsync();

        var response = await UploadAsync(admin, order.Id, "<script>alert(1)</script>"u8.ToArray(), "foto.png", "image/png");

        await response.ShouldBeProblemAsync(422, "invalid_image");
    }

    [Fact]
    public async Task Photos_cannot_be_read_without_login()
    {
        var (admin, order) = await OrderAsync();
        var photo = await (await UploadAsync(admin, order.Id, Png, "a.png", "image/png")).ReadAsync<PhotoDto>();

        (await factory.CreateClient().GetAsync($"/api/work-orders/{order.Id}/photos/{photo.Id}")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Checklist_is_saved_and_frozen_after_delivery()
    {
        var (admin, order) = await OrderAsync();
        var url = $"/api/work-orders/{order.Id}";

        var saved = await (await admin.PutJsonAsync($"{url}/inspection",
            new InspectionInput(FuelLevel.Half, ["Estepe", "Macaco"], "Risco no para-choque", "Óculos no porta-luvas"))).ReadAsync<InspectionDto>();
        saved.PresentItems.ShouldBe(["Estepe", "Macaco"]);
        saved.InspectedBy.ShouldBe("Administrador");

        await (await admin.PutJsonAsync($"{url}/inspection", new InspectionInput(null, ["Turbina"], null, null)))
            .ShouldBeProblemAsync(422, "invalid_checklist_item");

        (await admin.PostJsonAsync($"{url}/items", new AddWorkOrderItemRequest(WorkOrderItemType.Labor, null, null, "Revisão", 1, 100m, 0, null))).EnsureSuccessStatusCode();
        foreach (var action in new[] { "approve", "start", "complete", "deliver" })
            (await admin.PostAsync($"{url}/{action}", null)).EnsureSuccessStatusCode();

        await (await admin.PutJsonAsync($"{url}/inspection", new InspectionInput(FuelLevel.Full, [], null, null))).ShouldBeProblemAsync(422, "work_order_locked");
        await (await UploadAsync(admin, order.Id, Png, "a.png", "image/png")).ShouldBeProblemAsync(422, "work_order_locked");
        (await (await admin.GetAsync($"{url}/inspection")).ReadAsync<InspectionDto>()).FuelLevel.ShouldBe(FuelLevel.Half);
    }
}
