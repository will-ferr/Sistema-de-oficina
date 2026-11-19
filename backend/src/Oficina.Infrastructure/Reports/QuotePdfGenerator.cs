using System.Globalization;
using Oficina.Application.WorkOrders;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace Oficina.Infrastructure.Reports;

public sealed class QuotePdfGenerator : IQuotePdfGenerator
{
    private static readonly CultureInfo PtBr = CultureInfo.GetCultureInfo("pt-BR");
    private static readonly TimeZoneInfo Brazil = TimeZoneInfo.FindSystemTimeZoneById("America/Sao_Paulo");

    static QuotePdfGenerator() => QuestPDF.Settings.License = LicenseType.Community;

    public byte[] Generate(QuoteDocumentModel q) => Document.Create(document => document.Page(page =>
    {
        page.Size(PageSizes.A4);
        page.Margin(36);
        page.DefaultTextStyle(style => style.FontSize(10));

        page.Header().PaddingBottom(16).Row(row =>
        {
            row.RelativeItem().Column(column =>
            {
                column.Item().Text(q.Workshop.Name).FontSize(16).SemiBold();
                var contact = string.Join(" · ", new[] { q.Workshop.Document, q.Workshop.Phone }.Where(v => !string.IsNullOrWhiteSpace(v)));
                if (contact.Length > 0) column.Item().Text(contact).FontColor(Colors.Grey.Darken1);
                if (!string.IsNullOrWhiteSpace(q.Workshop.Address)) column.Item().Text(q.Workshop.Address).FontColor(Colors.Grey.Darken1);
            });
            row.ConstantItem(170).AlignRight().Column(column =>
            {
                column.Item().AlignRight().Text("ORÇAMENTO").FontSize(12).SemiBold().FontColor(Colors.Orange.Darken3);
                column.Item().AlignRight().Text($"OS-{q.Number:000000}").SemiBold();
                column.Item().AlignRight().Text($"Emitido em {Local(q.IssuedAt):dd/MM/yyyy}");
                if (q.ValidUntil is { } until) column.Item().AlignRight().Text($"Válido até {Local(until):dd/MM/yyyy}");
            });
        });

        page.Content().Column(column =>
        {
            column.Spacing(12);
            column.Item().Background(Colors.Grey.Lighten4).Padding(10).Column(info =>
            {
                info.Item().Text(text => { text.Span("Cliente: ").SemiBold(); text.Span(q.CustomerName); });
                info.Item().Text(text =>
                {
                    text.Span("Veículo: ").SemiBold();
                    text.Span($"{q.Vehicle} · placa {q.Plate} · {q.Mileage.ToString("N0", PtBr)} km");
                });
                info.Item().Text(text => { text.Span("Problema relatado: ").SemiBold(); text.Span(q.ReportedProblem); });
                if (!string.IsNullOrWhiteSpace(q.Diagnosis))
                    info.Item().Text(text => { text.Span("Diagnóstico: ").SemiBold(); text.Span(q.Diagnosis); });
            });

            column.Item().Table(table =>
            {
                table.ColumnsDefinition(c =>
                {
                    c.RelativeColumn(5);
                    c.RelativeColumn(1.2f);
                    c.RelativeColumn(2);
                    c.RelativeColumn(2);
                });
                table.Header(h =>
                {
                    h.Cell().BorderBottom(1).Padding(4).Text("Descrição").SemiBold();
                    h.Cell().BorderBottom(1).Padding(4).AlignRight().Text("Qtd.").SemiBold();
                    h.Cell().BorderBottom(1).Padding(4).AlignRight().Text("Unitário").SemiBold();
                    h.Cell().BorderBottom(1).Padding(4).AlignRight().Text("Total").SemiBold();
                });
                foreach (var item in q.Items)
                {
                    table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(4).Text(item.Description);
                    table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(4).AlignRight().Text(item.Quantity.ToString("0.###", PtBr));
                    table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(4).AlignRight().Text(item.UnitPrice.ToString("C2", PtBr));
                    table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(4).AlignRight().Text(item.Total.ToString("C2", PtBr));
                }
            });

            column.Item().AlignRight().Width(220).Column(totals =>
            {
                totals.Item().Row(r => { r.RelativeItem().Text("Subtotal"); r.AutoItem().Text(q.Subtotal.ToString("C2", PtBr)); });
                if (q.Discount > 0)
                    totals.Item().Row(r => { r.RelativeItem().Text("Desconto"); r.AutoItem().Text($"−{q.Discount.ToString("C2", PtBr)}"); });
                totals.Item().PaddingTop(4).BorderTop(1).Row(r =>
                {
                    r.RelativeItem().Text("Total").SemiBold().FontSize(12);
                    r.AutoItem().Text(q.Total.ToString("C2", PtBr)).SemiBold().FontSize(12);
                });
            });
        });

        page.Footer().Text("A aprovação pode ser feita pelo link enviado pela oficina ou presencialmente. Valores sujeitos a alteração caso sejam encontrados novos problemas durante o serviço.")
            .FontSize(8).FontColor(Colors.Grey.Darken1);
    })).GeneratePdf();

    private static DateTime Local(DateTimeOffset instant) => TimeZoneInfo.ConvertTime(instant, Brazil).DateTime;
}
