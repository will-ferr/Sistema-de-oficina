using Oficina.Domain.Common;
using Oficina.Domain.Customers;
using Oficina.Domain.People;
using Oficina.Domain.Vehicles;

namespace Oficina.Domain.Scheduling;

public enum AppointmentStatus
{
    Scheduled,
    /// <summary>The vehicle arrived and a work order was opened.</summary>
    CheckedIn,
    Canceled,
    NoShow
}

/// <summary>
/// A booked time for a vehicle to come in. The database forbids two scheduled appointments of the same
/// mechanic overlapping in time (exclusion constraint), so concurrent bookings cannot double-book anyone.
/// </summary>
public sealed class Appointment : BaseEntity
{
    public const int MinDurationMinutes = 15;
    public const int MaxDurationMinutes = 600;

    private Appointment() { }

    public Appointment(Guid customerId, Guid vehicleId, Guid? mechanicId, DateTimeOffset startsAt, int durationMinutes, string description)
    {
        CustomerId = customerId;
        VehicleId = vehicleId;
        Status = AppointmentStatus.Scheduled;
        Reschedule(mechanicId, startsAt, durationMinutes, description);
    }

    public Guid CustomerId { get; private set; }
    public Customer? Customer { get; private set; }
    public Guid VehicleId { get; private set; }
    public Vehicle? Vehicle { get; private set; }
    public Guid? MechanicId { get; private set; }
    public Employee? Mechanic { get; private set; }
    public DateTimeOffset StartsAt { get; private set; }
    public DateTimeOffset EndsAt { get; private set; }
    public string Description { get; private set; } = string.Empty;
    public AppointmentStatus Status { get; private set; }
    public Guid? WorkOrderId { get; private set; }
    public string? CancelReason { get; private set; }
    public uint Version { get; private set; }

    public int DurationMinutes => (int)(EndsAt - StartsAt).TotalMinutes;

    public void Reschedule(Guid? mechanicId, DateTimeOffset startsAt, int durationMinutes, string description)
    {
        EnsureScheduled();
        if (durationMinutes is < MinDurationMinutes or > MaxDurationMinutes)
            throw new DomainException("A duração deve ser entre 15 minutos e 10 horas.", "invalid_duration");
        if (string.IsNullOrWhiteSpace(description)) throw new DomainException("Descreva o serviço agendado.", "description_required");

        MechanicId = mechanicId;
        StartsAt = startsAt.ToUniversalTime();
        EndsAt = StartsAt.AddMinutes(durationMinutes);
        Description = description.Trim();
    }

    public void CheckIn(Guid workOrderId)
    {
        EnsureScheduled();
        Status = AppointmentStatus.CheckedIn;
        WorkOrderId = workOrderId;
    }

    public void Cancel(string reason)
    {
        EnsureScheduled();
        if (string.IsNullOrWhiteSpace(reason)) throw new DomainException("Informe o motivo do cancelamento.", "reason_required");
        Status = AppointmentStatus.Canceled;
        CancelReason = reason.Trim();
    }

    public void MarkNoShow(DateTimeOffset now)
    {
        EnsureScheduled();
        if (now < StartsAt) throw new DomainException("Só é possível marcar falta depois do horário agendado.", "too_early");
        Status = AppointmentStatus.NoShow;
    }

    public bool Overlaps(DateTimeOffset start, DateTimeOffset end) => StartsAt < end && start < EndsAt;

    private void EnsureScheduled()
    {
        if (Status != AppointmentStatus.Scheduled)
            throw new DomainException("Este agendamento já foi encerrado e não pode ser alterado.", "appointment_closed");
    }
}
