namespace Oficina.Domain.Common;

/// <summary>
/// Base for every persisted entity. Ids are UUID v7 (time-ordered), which keeps
/// B-tree indexes compact and does not reveal record counts the way sequential ints do.
/// </summary>
public abstract class BaseEntity : IAuditable
{
    public Guid Id { get; protected set; } = Guid.CreateVersion7();

    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset? UpdatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public Guid? UpdatedBy { get; set; }
}
