using System.Globalization;
using Oficina.Application.Inventory;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace Oficina.Infrastructure.Reports;

public sealed class PurchaseOrderPdfGenerator : IPurchaseOrderPdfGenerator
{
    private static readonly CultureInfo PtBr = CultureInfo.GetCultureInfo("pt-BR");

    static PurchaseOrderPdfGenerator() => QuestPDF.Settings.License = LicenseType.Community;

    public byte[] Generate(PurchaseOrderDocument document)
    {
        var (workshop, order) = (document.Workshop, document.Order);
        return Document.Create(container => container.Page(page =>
        {
            page.Size(PageSizes.A4);
            page.Margin(36);
            page.DefaultTextStyle(style => style.FontSize(10));

            page.Header().PaddingBottom(16).Row(row =>
            {
                row.RelativeItem().Column(column =>
                {
                    column.Item().Text(workshop.Name).FontSize(16).SemiBold();
                    var contact = string.Join(" · ", new[] { workshop.Document, workshop.Phone }.Where(v => !string.IsNullOrWhiteSpace(v)));
                    if (contact.Length > 0) column.Item().Text(contact).FontColor(Colors.Grey.Darken1);
                    if (!string.IsNullOrWhiteSpace(workshop.Address)) column.Item().Text(workshop.Address).FontColor(Colors.Grey.Darken1);
                });
                row.ConstantItem(180).AlignRight().Column(column =>
                {
                    column.Item().AlignRight().Text("PEDIDO DE COMPRA").FontSize(12).SemiBold().FontColor(Colors.Orange.Darken3);
                    column.Item().AlignRight().Text($"PC-{order.Number:000000}").SemiBold();
                    if (order.ExpectedAt is { } expected) column.Item().AlignRight().Text($"Entrega prevista: {expected.ToString("dd/MM/yyyy", PtBr)}");
                });
            });

            page.Content().Column(column =>
            {
                column.Spacing(12);
                column.Item().Text(text =>
                {
                    text.Span("Fornecedor: ").SemiBold();
                    text.Span(order.SupplierName + (order.SupplierContact is { } c ? $" · aos cuidados de {c}" : ""));
                });

                column.Item().Table(table =>
                {
                    table.ColumnsDefinition(c =>
                    {
                        c.RelativeColumn(5);
                        c.RelativeColumn(1.5f);
                        c.RelativeColumn(2);
                        c.RelativeColumn(2);
                    });
                    table.Header(h =>
                    {
                        h.Cell().BorderBottom(1).Padding(4).Text("Produto").SemiBold();
                        h.Cell().BorderBottom(1).Padding(4).AlignRight().Text("Qtd.").SemiBold();
                        h.Cell().BorderBottom(1).Padding(4).AlignRight().Text("Custo unit.").SemiBold();
                        h.Cell().BorderBottom(1).Padding(4).AlignRight().Text("Total").SemiBold();
                    });
                    foreach (var item in order.Items)
                    {
                        table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(4).Text(item.Description);
                        table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(4).AlignRight().Text($"{item.Quantity.ToString("0.###", PtBr)} {item.Unit}");
                        table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(4).AlignRight().Text(item.UnitCost.ToString("C2", PtBr));
                        table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(4).AlignRight().Text(item.Total.ToString("C2", PtBr));
                    }
                });

                column.Item().AlignRight().Text($"Total estimado: {order.Total.ToString("C2", PtBr)}").SemiBold().FontSize(12);
                if (!string.IsNullOrWhiteSpace(order.Notes)) column.Item().Text($"Observações: {order.Notes}");
            });
        })).GeneratePdf();
    }
}
