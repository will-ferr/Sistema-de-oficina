using Oficina.Domain.Common;
using Oficina.Domain.Vehicles;

namespace Oficina.Domain.Customers;

public enum PersonType
{
    Individual,
    Company
}

/// <summary>Postal address (stored in the owner's table).</summary>
public sealed record Address(
    string Street,
    string Number,
    string? Complement,
    string District,
    string City,
    string State,
    string ZipCode);

public sealed class Customer : BaseEntity, ISoftDeletable
{
    private readonly List<Vehicle> _vehicles = [];

    private Customer() { }

    public Customer(PersonType type, string name, string document, string phone) =>
        Update(type, name, null, document, phone, null, null, null, null);

    public PersonType Type { get; private set; }
    /// <summary>Full name (individual) or legal name (company).</summary>
    public string Name { get; private set; } = string.Empty;
    public string? TradeName { get; private set; }
    /// <summary>CPF or CNPJ, digits only.</summary>
    public string Document { get; private set; } = string.Empty;
    public string Phone { get; private set; } = string.Empty;
    public string? WhatsApp { get; private set; }
    public string? Email { get; private set; }
    public Address? Address { get; private set; }
    public string? Notes { get; private set; }

    public IReadOnlyCollection<Vehicle> Vehicles => _vehicles;

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAt { get; set; }
    public Guid? DeletedBy { get; set; }

    public void Update(
        PersonType type, string name, string? tradeName, string document, string phone,
        string? whatsApp, string? email, Address? address, string? notes)
    {
        var digits = BrazilianDocument.Digits(document);
        var valid = type == PersonType.Individual ? BrazilianDocument.IsValidCpf(digits) : BrazilianDocument.IsValidCnpj(digits);
        if (!valid)
            throw new DomainException(type == PersonType.Individual ? "CPF inválido." : "CNPJ inválido.", "invalid_document");

        Type = type;
        Name = name.Trim();
        TradeName = Clean(tradeName);
        Document = digits;
        Phone = BrazilianDocument.Digits(phone);
        WhatsApp = Clean(BrazilianDocument.Digits(whatsApp));
        Email = Clean(email)?.ToLowerInvariant();
        Address = address;
        Notes = Clean(notes);
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
