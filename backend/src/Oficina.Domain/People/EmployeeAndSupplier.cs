using Oficina.Domain.Common;

namespace Oficina.Domain.People;

public enum EmployeeStatus
{
    Active,
    OnLeave,
    Terminated
}

public sealed class Employee : BaseEntity, ISoftDeletable
{
    private Employee() { }

    public Employee(string name, string cpf, string phone, string position, DateOnly hireDate) =>
        Update(name, cpf, phone, null, position, null, hireDate, EmployeeStatus.Active);

    public string Name { get; private set; } = string.Empty;
    public string Cpf { get; private set; } = string.Empty;
    public string Phone { get; private set; } = string.Empty;
    public string? Email { get; private set; }
    /// <summary>Job title, e.g. "Mecânico", "Eletricista", "Atendente".</summary>
    public string Position { get; private set; } = string.Empty;
    public string? Specialty { get; private set; }
    public DateOnly HireDate { get; private set; }
    public EmployeeStatus Status { get; private set; }
    /// <summary>Percentage paid on the services and labor this employee performs (0 to 100).</summary>
    public decimal CommissionPercent { get; private set; }

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAt { get; set; }
    public Guid? DeletedBy { get; set; }

    public bool CanBeAssigned => Status == EmployeeStatus.Active;

    public void Update(string name, string cpf, string phone, string? email, string position, string? specialty,
        DateOnly hireDate, EmployeeStatus status, decimal commissionPercent = 0)
    {
        if (!BrazilianDocument.IsValidCpf(cpf)) throw new DomainException("CPF inválido.", "invalid_document");
        if (commissionPercent is < 0 or > 100)
            throw new DomainException("A comissão deve estar entre 0% e 100%.", "invalid_commission");

        Name = name.Trim();
        Cpf = BrazilianDocument.Digits(cpf);
        Phone = BrazilianDocument.Digits(phone);
        Email = string.IsNullOrWhiteSpace(email) ? null : email.Trim().ToLowerInvariant();
        Position = position.Trim();
        Specialty = string.IsNullOrWhiteSpace(specialty) ? null : specialty.Trim();
        HireDate = hireDate;
        Status = status;
        CommissionPercent = decimal.Round(commissionPercent, 2);
    }
}

public sealed class Supplier : BaseEntity, ISoftDeletable
{
    private Supplier() { }

    public Supplier(string name) => Update(name, null, null, null, null, null);

    public string Name { get; private set; } = string.Empty;
    /// <summary>CNPJ (or CPF), digits only.</summary>
    public string? Document { get; private set; }
    public string? ContactName { get; private set; }
    public string? Phone { get; private set; }
    public string? Email { get; private set; }
    public string? Notes { get; private set; }

    public bool IsDeleted { get; set; }
    public DateTimeOffset? DeletedAt { get; set; }
    public Guid? DeletedBy { get; set; }

    public void Update(string name, string? document, string? contactName, string? phone, string? email, string? notes)
    {
        var digits = BrazilianDocument.Digits(document);
        if (digits.Length > 0 && !BrazilianDocument.IsValid(digits))
            throw new DomainException("CNPJ/CPF inválido.", "invalid_document");

        Name = name.Trim();
        Document = digits.Length > 0 ? digits : null;
        ContactName = string.IsNullOrWhiteSpace(contactName) ? null : contactName.Trim();
        Phone = string.IsNullOrWhiteSpace(phone) ? null : BrazilianDocument.Digits(phone);
        Email = string.IsNullOrWhiteSpace(email) ? null : email.Trim().ToLowerInvariant();
        Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
    }
}
