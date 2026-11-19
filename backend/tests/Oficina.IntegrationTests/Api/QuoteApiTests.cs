using System.Net;
using Oficina.Application.Customers;
using Oficina.Application.Vehicles;
using Oficina.Application.WorkOrders;
using Oficina.Domain.WorkOrders;
using Oficina.IntegrationTests.Infrastructure;
using Shouldly;

namespace Oficina.IntegrationTests.Api;

[Collection(ApiCollection.Name)]
public class QuoteApiTests(OficinaApiFactory factory)
{
    private async Task<(HttpClient Admin, WorkOrderDetails Order, string Token)> QuoteSentAsync()
    {
        var admin = await factory.CreateAdminClientAsync();
        var customer = await (await admin.PostJsonAsync("/api/customers", TestData.Customer(name: "Joana Ribeiro Teste"))).ReadAsync<CustomerDetails>();
        var vehicle = await (await admin.PostJsonAsync("/api/vehicles", TestData.Vehicle(customer.Id))).ReadAsync<VehicleDetails>();
        var order = await (await admin.PostJsonAsync("/api/work-orders", new CreateWorkOrderRequest(customer.Id, vehicle.Id, 60_000, "Ruído no motor", null, "Cliente exigente")))
            .ReadAsync<WorkOrderDetails>();
        (await admin.PostJsonAsync($"/api/work-orders/{order.Id}/items",
            new AddWorkOrderItemRequest(WorkOrderItemType.Labor, null, null, "Regulagem", 1, 300m, 0, null))).EnsureSuccessStatusCode();

        var link = await (await admin.PostAsync($"/api/work-orders/{order.Id}/quote/link", null)).ReadAsync<QuoteLinkDto>();
        link.Path.ShouldStartWith("/orcamento/");
        return (admin, order, link.Path["/orcamento/".Length..]);
    }

    [Fact]
    public async Task Customer_sees_the_quote_without_login_and_without_internal_data()
    {
        var (_, order, token) = await QuoteSentAsync();
        var anonymous = factory.CreateClient();

        var response = await anonymous.GetAsync($"/api/public/quotes/{token}");
        var body = await response.Content.ReadAsStringAsync();
        var quote = await response.ReadAsync<PublicQuoteDto>();

        quote.Number.ShouldBe(order.Number);
        quote.CustomerFirstName.ShouldBe("Joana");
        quote.Total.ShouldBe(300m);
        quote.State.ShouldBe(QuoteState.Pending);
        body.ShouldNotContain("Cliente exigente"); // internal notes never leave the workshop

        var pdf = await anonymous.GetAsync($"/api/public/quotes/{token}/pdf");
        (await pdf.Content.ReadAsByteArrayAsync()).Take(4).ShouldBe("%PDF"u8.ToArray());
    }

    [Fact]
    public async Task Customer_approval_moves_the_order_and_is_recorded_once()
    {
        var (admin, order, token) = await QuoteSentAsync();
        var anonymous = factory.CreateClient();

        var approved = await (await anonymous.PostAsync($"/api/public/quotes/{token}/approve", null)).ReadAsync<PublicQuoteDto>();

        approved.State.ShouldBe(QuoteState.Approved);
        var updated = await (await admin.GetAsync($"/api/work-orders/{order.Id}")).ReadAsync<WorkOrderDetails>();
        updated.Status.ShouldBe(WorkOrderStatus.Approved);
        updated.History.First().UserName.ShouldBe("Cliente (link de aprovação)");

        await (await anonymous.PostAsync($"/api/public/quotes/{token}/approve", null)).ShouldBeProblemAsync(422, "quote_unavailable");
    }

    [Fact]
    public async Task A_quote_changed_after_sending_cannot_be_approved_through_the_old_link()
    {
        var (admin, order, token) = await QuoteSentAsync();
        (await admin.PostJsonAsync($"/api/work-orders/{order.Id}/items",
            new AddWorkOrderItemRequest(WorkOrderItemType.Labor, null, null, "Extra", 1, 50m, 0, null))).EnsureSuccessStatusCode();
        var anonymous = factory.CreateClient();

        (await (await anonymous.GetAsync($"/api/public/quotes/{token}")).ReadAsync<PublicQuoteDto>()).State.ShouldBe(QuoteState.Changed);
        await (await anonymous.PostAsync($"/api/public/quotes/{token}/approve", null)).ShouldBeProblemAsync(422, "quote_changed");
    }

    [Fact]
    public async Task Customer_can_reject_with_a_reason()
    {
        var (admin, order, token) = await QuoteSentAsync();

        var rejected = await (await factory.CreateClient().PostJsonAsync($"/api/public/quotes/{token}/reject",
            new ReasonRequest("Vou pensar"))).ReadAsync<PublicQuoteDto>();

        rejected.State.ShouldBe(QuoteState.Rejected);
        var updated = await (await admin.GetAsync($"/api/work-orders/{order.Id}")).ReadAsync<WorkOrderDetails>();
        updated.Status.ShouldBe(WorkOrderStatus.AwaitingApproval);
        updated.CustomerRejectionReason.ShouldBe("Vou pensar");
    }

    [Fact]
    public async Task A_new_link_invalidates_the_previous_one_and_unknown_tokens_reveal_nothing()
    {
        var (admin, order, oldToken) = await QuoteSentAsync();
        (await admin.PostAsync($"/api/work-orders/{order.Id}/quote/link", null)).EnsureSuccessStatusCode();
        var anonymous = factory.CreateClient();

        (await anonymous.GetAsync($"/api/public/quotes/{oldToken}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await anonymous.GetAsync("/api/public/quotes/inexistente")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Staff_can_download_the_quote_pdf()
    {
        var (admin, order, _) = await QuoteSentAsync();

        var pdf = await admin.GetAsync($"/api/work-orders/{order.Id}/quote/pdf");

        pdf.Content.Headers.ContentType!.MediaType.ShouldBe("application/pdf");
        (await pdf.Content.ReadAsByteArrayAsync()).Take(4).ShouldBe("%PDF"u8.ToArray());
    }
}
