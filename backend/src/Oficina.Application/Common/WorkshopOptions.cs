namespace Oficina.Application.Common;

/// <summary>Identification of the workshop printed on quotes and used in customer messages.</summary>
public sealed class WorkshopOptions
{
    public const string Section = "Workshop";

    public string Name { get; init; } = "Oficina";
    public string? Document { get; init; }
    public string? Phone { get; init; }
    public string? Address { get; init; }
}
