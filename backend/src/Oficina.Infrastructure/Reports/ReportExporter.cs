using System.Globalization;
using ClosedXML.Excel;
using Oficina.Application.Reports;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace Oficina.Infrastructure.Reports;

public sealed class ReportExporter : IReportExporter
{
    private static readonly CultureInfo PtBr = CultureInfo.GetCultureInfo("pt-BR");

    static ReportExporter() => QuestPDF.Settings.License = LicenseType.Community;

    public ExportedFile ToExcel(ReportTable report)
    {
        using var workbook = new XLWorkbook();
        var sheet = workbook.Worksheets.Add("Relatório");

        sheet.Cell(1, 1).Value = report.Title;
        sheet.Cell(1, 1).Style.Font.Bold = true;
        sheet.Cell(1, 1).Style.Font.FontSize = 14;
        sheet.Cell(2, 1).Value = Period(report);

        const int headerRow = 4;
        for (var c = 0; c < report.Columns.Count; c++)
        {
            var cell = sheet.Cell(headerRow, c + 1);
            cell.Value = report.Columns[c].Label;
            cell.Style.Font.Bold = true;
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#E8E8EC");
        }

        for (var r = 0; r < report.Rows.Count; r++)
        {
            for (var c = 0; c < report.Columns.Count; c++)
            {
                var cell = sheet.Cell(headerRow + 1 + r, c + 1);
                // Real numbers and dates, so the spreadsheet can sum and sort them.
                switch (report.Rows[r][c])
                {
                    case decimal d: cell.Value = d; break;
                    case int i: cell.Value = i; break;
                    case DateOnly date: cell.Value = date.ToDateTime(TimeOnly.MinValue); break;
                    case { } other: cell.Value = other.ToString(); break;
                }

                cell.Style.NumberFormat.Format = report.Columns[c].Type switch
                {
                    ReportColumnType.Money => "R$ #,##0.00",
                    ReportColumnType.Number => "#,##0.###",
                    ReportColumnType.Date => "dd/mm/yyyy",
                    _ => "@"
                };
            }
        }

        sheet.Columns().AdjustToContents(headerRow, headerRow + report.Rows.Count, 8, 60);
        sheet.SheetView.FreezeRows(headerRow);

        using var stream = new MemoryStream();
        workbook.SaveAs(stream);
        return new ExportedFile(stream.ToArray(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", FileName(report, "xlsx"));
    }

    public ExportedFile ToPdf(ReportTable report)
    {
        var content = Document.Create(document => document.Page(page =>
        {
            page.Size(report.Columns.Count > 4 ? PageSizes.A4.Landscape() : PageSizes.A4);
            page.Margin(32);
            page.DefaultTextStyle(style => style.FontSize(9));

            page.Header().PaddingBottom(12).Column(column =>
            {
                column.Item().Text(report.Title).FontSize(16).SemiBold();
                column.Item().Text(Period(report)).FontColor(Colors.Grey.Darken1);
            });

            page.Content().Table(table =>
            {
                table.ColumnsDefinition(columns =>
                {
                    foreach (var column in report.Columns)
                    {
                        if (column.Type == ReportColumnType.Text) columns.RelativeColumn(2);
                        else columns.RelativeColumn();
                    }
                });

                table.Header(header =>
                {
                    foreach (var column in report.Columns)
                    {
                        var cell = header.Cell().Background(Colors.Grey.Lighten3).Padding(4);
                        var text = IsNumeric(column) ? cell.AlignRight() : cell;
                        text.Text(column.Label).SemiBold();
                    }
                });

                foreach (var row in report.Rows)
                {
                    for (var c = 0; c < report.Columns.Count; c++)
                    {
                        var cell = table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(4);
                        var text = IsNumeric(report.Columns[c]) ? cell.AlignRight() : cell;
                        text.Text(Format(row[c], report.Columns[c].Type));
                    }
                }
            });

            page.Footer().AlignRight().Text(text =>
            {
                text.Span("Página ");
                text.CurrentPageNumber();
                text.Span(" de ");
                text.TotalPages();
            });
        })).GeneratePdf();

        return new ExportedFile(content, "application/pdf", FileName(report, "pdf"));
    }

    private static bool IsNumeric(ReportColumn column) => column.Type is ReportColumnType.Money or ReportColumnType.Number;

    private static string Format(object? value, ReportColumnType type) => value switch
    {
        null => "",
        decimal d when type == ReportColumnType.Money => d.ToString("C2", PtBr),
        decimal d => d.ToString("#,##0.###", PtBr),
        int i => i.ToString("N0", PtBr),
        DateOnly date => date.ToString("dd/MM/yyyy", PtBr),
        _ => value.ToString() ?? ""
    };

    private static string Period(ReportTable report) =>
        $"Período: {report.From.ToString("dd/MM/yyyy", PtBr)} a {report.To.ToString("dd/MM/yyyy", PtBr)}";

    private static string FileName(ReportTable report, string extension)
    {
        var slug = new string(report.Title.Normalize(System.Text.NormalizationForm.FormD)
            .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
            .Select(c => char.IsAsciiLetterOrDigit(c) ? char.ToLowerInvariant(c) : '-').ToArray());
        return $"{slug}-{report.From:yyyyMMdd}-{report.To:yyyyMMdd}.{extension}";
    }
}
