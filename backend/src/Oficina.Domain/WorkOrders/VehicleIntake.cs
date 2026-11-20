using Oficina.Domain.Common;

namespace Oficina.Domain.WorkOrders;

public enum FuelLevel
{
    Reserve,
    Quarter,
    Half,
    ThreeQuarters,
    Full
}

/// <summary>
/// Checklist filled when the vehicle arrives: what came with it and its condition. Together with the photos,
/// it settles later disagreements about scratches, missing items or fuel.
/// </summary>
public sealed class VehicleInspection : BaseEntity
{
    /// <summary>Items checked at the vehicle entry.</summary>
    public static readonly string[] ChecklistItems =
    [
        "Estepe", "Macaco", "Chave de roda", "Triângulo", "Documento do veículo", "Manual",
        "Tapetes", "Rádio/multimídia", "Calotas", "Antena", "Capacete"
    ];

    private VehicleInspection() { }

    public VehicleInspection(Guid workOrderId) => WorkOrderId = workOrderId;

    public Guid WorkOrderId { get; private set; }
    public FuelLevel? FuelLevel { get; private set; }
    /// <summary>Checklist items present in the vehicle.</summary>
    public List<string> PresentItems { get; private set; } = [];
    public string? Damages { get; private set; }
    public string? Belongings { get; private set; }
    public string? InspectedBy { get; private set; }

    public void Update(FuelLevel? fuelLevel, IEnumerable<string> presentItems, string? damages, string? belongings, string? inspectedBy)
    {
        var items = presentItems.Distinct().ToList();
        var unknown = items.FirstOrDefault(i => !ChecklistItems.Contains(i));
        if (unknown is not null) throw new DomainException($"Item de checklist desconhecido: {unknown}.", "invalid_checklist_item");

        FuelLevel = fuelLevel;
        PresentItems = items;
        Damages = string.IsNullOrWhiteSpace(damages) ? null : damages.Trim();
        Belongings = string.IsNullOrWhiteSpace(belongings) ? null : belongings.Trim();
        InspectedBy = inspectedBy;
    }
}

public sealed class WorkOrderPhoto : BaseEntity
{
    public const int MaxPerWorkOrder = 20;
    public const long MaxSizeBytes = 10 * 1024 * 1024;

    private WorkOrderPhoto() { }

    public WorkOrderPhoto(Guid workOrderId, string contentType, long sizeBytes, string? caption, string? uploadedBy)
    {
        WorkOrderId = workOrderId;
        ContentType = contentType;
        SizeBytes = sizeBytes;
        Caption = string.IsNullOrWhiteSpace(caption) ? null : caption.Trim();
        UploadedBy = uploadedBy;
        StorageKey = $"work-orders/{workOrderId:N}/{Id:N}{Extension(contentType)}";
    }

    public Guid WorkOrderId { get; private set; }
    /// <summary>Path in the file storage, built only from ids (never from the uploaded file name).</summary>
    public string StorageKey { get; private set; } = string.Empty;
    public string ContentType { get; private set; } = string.Empty;
    public long SizeBytes { get; private set; }
    public string? Caption { get; private set; }
    public string? UploadedBy { get; private set; }

    private static string Extension(string contentType) => contentType switch
    {
        "image/jpeg" => ".jpg",
        "image/png" => ".png",
        "image/webp" => ".webp",
        _ => throw new DomainException("Formato de imagem não suportado.", "invalid_image")
    };

    /// <summary>Detects the image type from the file signature (magic bytes); null when it is not a supported image.</summary>
    public static string? DetectContentType(ReadOnlySpan<byte> header)
    {
        if (header.Length >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF) return "image/jpeg";
        if (header.Length >= 8 && header[..8].SequenceEqual(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A })) return "image/png";
        if (header.Length >= 12 && header[..4].SequenceEqual("RIFF"u8) && header[8..12].SequenceEqual("WEBP"u8)) return "image/webp";
        return null;
    }
}
