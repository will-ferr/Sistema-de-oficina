using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Oficina.Application.Common;
using Oficina.Application.Common.Abstractions;
using Oficina.Application.Common.Exceptions;
using Oficina.Application.WorkOrders;
using Oficina.Domain.Common;
using Oficina.Domain.Scheduling;

namespace Oficina.Application.Scheduling;

public sealed record AppointmentInput(
    Guid CustomerId, Guid VehicleId, Guid? MechanicId, DateTimeOffset StartsAt, int DurationMinutes, string Description);

public sealed record CheckInRequest(int EntryMileage, string? ReportedProblem);

public sealed record AppointmentDto(
    Guid Id, Guid CustomerId, string CustomerName, string CustomerPhone, string? CustomerWhatsApp,
    Guid VehicleId, string VehiclePlate, string VehicleDescription, Guid? MechanicId, string? MechanicName,
    DateTimeOffset StartsAt, DateTimeOffset EndsAt, int DurationMinutes, string Description, AppointmentStatus Status,
    Guid? WorkOrderId, string? CancelReason);

public sealed class AppointmentInputValidator : AbstractValidator<AppointmentInput>
{
    public AppointmentInputValidator()
    {
        RuleFor(x => x.CustomerId).NotEmpty().WithMessage("Selecione o cliente.");
        RuleFor(x => x.VehicleId).NotEmpty().WithMessage("Selecione o veículo.");
        RuleFor(x => x.DurationMinutes).InclusiveBetween(Appointment.MinDurationMinutes, Appointment.MaxDurationMinutes)
            .WithMessage("A duração deve ser entre 15 minutos e 10 horas.");
        RuleFor(x => x.Description).RequiredText("o serviço agendado", 500);
    }
}

public sealed class CheckInRequestValidator : AbstractValidator<CheckInRequest>
{
    public CheckInRequestValidator()
    {
        RuleFor(x => x.EntryMileage).GreaterThanOrEqualTo(0).WithMessage("A quilometragem não pode ser negativa.");
        RuleFor(x => x.ReportedProblem).OptionalText(2000);
    }
}

public sealed class AppointmentService(IAppDbContext db, WorkOrderService workOrders, TimeProvider clock)
{
    private const int MaxRangeDays = 62;

    public async Task<IReadOnlyList<AppointmentDto>> ListAsync(DateOnly from, DateOnly to, Guid? mechanicId, CancellationToken ct)
    {
        if (to < from || to.DayNumber - from.DayNumber > MaxRangeDays)
            throw new DomainException($"Informe um período de até {MaxRangeDays} dias.", "invalid_period");

        var (start, end) = (BusinessCalendar.StartOfDay(from), BusinessCalendar.StartOfDay(to.AddDays(1)));
        var query = db.Appointments.AsNoTracking().IgnoreQueryFilters().Where(a => a.StartsAt < end && a.EndsAt > start);
        if (mechanicId is { } id) query = query.Where(a => a.MechanicId == id);

        return await Project(query.OrderBy(a => a.StartsAt)).ToListAsync(ct);
    }

    public async Task<AppointmentDto> GetAsync(Guid id, CancellationToken ct) =>
        await Project(db.Appointments.AsNoTracking().IgnoreQueryFilters().Where(a => a.Id == id)).SingleOrDefaultAsync(ct)
        ?? throw new NotFoundException("Agendamento", id);

    public async Task<AppointmentDto> CreateAsync(AppointmentInput input, CancellationToken ct)
    {
        await ValidateAsync(input, null, ct);
        var appointment = new Appointment(input.CustomerId, input.VehicleId, input.MechanicId, input.StartsAt, input.DurationMinutes, input.Description);
        db.Appointments.Add(appointment);
        await db.SaveChangesAsync(ct);
        return await GetAsync(appointment.Id, ct);
    }

    public async Task<AppointmentDto> UpdateAsync(Guid id, AppointmentInput input, CancellationToken ct)
    {
        var appointment = await LoadAsync(id, ct);
        if (appointment.CustomerId != input.CustomerId || appointment.VehicleId != input.VehicleId)
            throw new DomainException("Para trocar o cliente ou o veículo, cancele e crie outro agendamento.", "appointment_customer_locked");
        await ValidateAsync(input, id, ct);
        appointment.Reschedule(input.MechanicId, input.StartsAt, input.DurationMinutes, input.Description);
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<AppointmentDto> CancelAsync(Guid id, string reason, CancellationToken ct)
    {
        var appointment = await LoadAsync(id, ct);
        appointment.Cancel(reason);
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<AppointmentDto> MarkNoShowAsync(Guid id, CancellationToken ct)
    {
        var appointment = await LoadAsync(id, ct);
        appointment.MarkNoShow(clock.GetUtcNow());
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    /// <summary>The vehicle arrived: opens the work order and links it to the appointment, together.</summary>
    public async Task<WorkOrderDetails> CheckInAsync(Guid id, CheckInRequest request, CancellationToken ct)
    {
        var orderId = await db.InTransactionAsync(async () =>
        {
            var appointment = await LoadAsync(id, ct);
            if (appointment.Status != AppointmentStatus.Scheduled)
                throw new DomainException("Este agendamento já foi encerrado e não pode ser alterado.", "appointment_closed");

            var problem = string.IsNullOrWhiteSpace(request.ReportedProblem) ? appointment.Description : request.ReportedProblem;
            var order = await workOrders.CreateAsync(new CreateWorkOrderRequest(appointment.CustomerId, appointment.VehicleId,
                request.EntryMileage, problem, null, $"Agendamento de {BusinessCalendar.ToLocalDate(appointment.StartsAt):dd/MM/yyyy}"), ct);

            appointment.CheckIn(order.Id);
            await db.SaveChangesAsync(ct);
            return order.Id;
        }, ct);

        return await workOrders.GetAsync(orderId, ct);
    }

    private async Task ValidateAsync(AppointmentInput input, Guid? exceptId, CancellationToken ct)
    {
        if (input.StartsAt < clock.GetUtcNow().AddDays(-1))
            throw new DomainException("Não é possível agendar em uma data passada.", "appointment_in_past");

        var vehicle = await db.Vehicles.AsNoTracking().SingleOrDefaultAsync(v => v.Id == input.VehicleId, ct)
                      ?? throw new NotFoundException("Veículo", input.VehicleId);
        if (vehicle.CustomerId != input.CustomerId)
            throw new DomainException("Este veículo não pertence ao cliente selecionado.", "vehicle_customer_mismatch");

        if (input.MechanicId is not { } mechanicId) return;

        var mechanic = await db.Employees.AsNoTracking().SingleOrDefaultAsync(e => e.Id == mechanicId, ct)
                       ?? throw new NotFoundException("Funcionário", mechanicId);
        if (!mechanic.CanBeAssigned)
            throw new DomainException($"{mechanic.Name} não está ativo e não pode receber agendamentos.", "employee_inactive");

        // Friendly message for the common case; the exclusion constraint still guards simultaneous bookings.
        var (start, end) = (input.StartsAt.ToUniversalTime(), input.StartsAt.ToUniversalTime().AddMinutes(input.DurationMinutes));
        if (await db.Appointments.AnyAsync(a => a.MechanicId == mechanicId && a.Id != exceptId
                                                && a.Status == AppointmentStatus.Scheduled && a.StartsAt < end && start < a.EndsAt, ct))
            throw new ConflictException($"{mechanic.Name} já tem um agendamento nesse horário.");
    }

    private async Task<Appointment> LoadAsync(Guid id, CancellationToken ct) =>
        await db.Appointments.SingleOrDefaultAsync(a => a.Id == id, ct) ?? throw new NotFoundException("Agendamento", id);

    private static IQueryable<AppointmentDto> Project(IQueryable<Appointment> query) =>
        query.Select(a => new AppointmentDto(a.Id, a.CustomerId, a.Customer!.Name, a.Customer.Phone, a.Customer.WhatsApp,
            a.VehicleId, a.Vehicle!.Plate, a.Vehicle.Brand + " " + a.Vehicle.Model, a.MechanicId, a.Mechanic != null ? a.Mechanic.Name : null,
            a.StartsAt, a.EndsAt, (int)(a.EndsAt - a.StartsAt).TotalMinutes, a.Description, a.Status, a.WorkOrderId, a.CancelReason));
}
