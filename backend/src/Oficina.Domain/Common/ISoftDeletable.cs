namespace Oficina.Domain.Common;

/// <summary>
/// Entities that are hidden instead of physically removed (master data such as customers,
/// vehicles and products). Work orders and financial records are never deleted: they are canceled.
/// </summary>
public interface ISoftDeletable
{
    bool IsDeleted { get; set; }
    DateTimeOffset? DeletedAt { get; set; }
    Guid? DeletedBy { get; set; }
}
