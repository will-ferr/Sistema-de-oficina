using Microsoft.EntityFrameworkCore;
using Oficina.Domain.Catalog;

namespace Oficina.Infrastructure.Persistence;

/// <summary>
/// Default reference data, inserted only when missing (idempotent). Everything here can be edited
/// or removed in the application afterwards.
/// </summary>
internal static class ReferenceDataSeeder
{
    private static readonly Dictionary<CategoryKind, string[]> Categories = new()
    {
        [CategoryKind.Service] =
        [
            "Manutenção preventiva", "Motor", "Freios", "Suspensão e direção", "Pneus e rodas",
            "Elétrica e diagnóstico", "Transmissão"
        ],
        [CategoryKind.Product] =
        [
            "Lubrificantes", "Filtros", "Freios", "Suspensão", "Elétrica", "Pneus", "Peças de motor", "Acessórios"
        ],
        [CategoryKind.Revenue] = ["Serviços", "Venda de peças", "Outras receitas"],
        [CategoryKind.Expense] = ["Compra de peças", "Aluguel", "Salários", "Energia e água", "Impostos", "Outras despesas"]
    };

    /// <summary>Example services from the project specification, with indicative prices (editable).</summary>
    private static readonly (string Name, string Category, decimal Price, int Minutes, ServiceApplicability Applies)[] Services =
    [
        ("Troca de óleo", "Manutenção preventiva", 80m, 30, ServiceApplicability.Both),
        ("Alinhamento", "Suspensão e direção", 90m, 45, ServiceApplicability.Car),
        ("Balanceamento", "Pneus e rodas", 60m, 40, ServiceApplicability.Both),
        ("Revisão preventiva", "Manutenção preventiva", 250m, 120, ServiceApplicability.Both),
        ("Troca de pastilhas de freio", "Freios", 120m, 60, ServiceApplicability.Both),
        ("Manutenção de motor", "Motor", 400m, 480, ServiceApplicability.Both),
        ("Troca de pneus", "Pneus e rodas", 50m, 30, ServiceApplicability.Both),
        ("Revisão de suspensão", "Suspensão e direção", 180m, 90, ServiceApplicability.Both),
        ("Diagnóstico eletrônico", "Elétrica e diagnóstico", 150m, 60, ServiceApplicability.Both),
        ("Manutenção de transmissão", "Transmissão", 350m, 240, ServiceApplicability.Both)
    ];

    public static async Task SeedAsync(AppDbContext db, CancellationToken ct)
    {
        if (await db.Categories.AnyAsync(ct)) return; // already initialized; respect the user's edits

        var created = Categories
            .SelectMany(pair => pair.Value.Select(name => new Category(pair.Key, name)))
            .ToList();
        db.Categories.AddRange(created);

        foreach (var s in Services)
        {
            var category = created.Single(c => c.Kind == CategoryKind.Service && c.Name == s.Category);
            db.ServiceOfferings.Add(new ServiceOffering(s.Name, category.Id, s.Price, s.Minutes, s.Applies));
        }

        await db.SaveChangesAsync(ct);
    }
}
