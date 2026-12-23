"""Transactional appointment booking service with slot revalidation and row-level locking."""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import and_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.appointment import (
    Appointment,
    AppointmentStatus,
    DoctorLeave,
    DoctorSchedule,
)
from app.models.audit import AuditLog
from app.models.user import Doctor, DoctorVerificationStatus, Patient


class BookingError(Exception):
    """Base domain exception for appointment booking failures."""


class SlotAlreadyBookedError(BookingError):
    """Raised when a requested doctor slot is already occupied."""


class SlotUnavailableError(BookingError):
    """Raised when a slot is outside schedule, on leave, or in the past."""


class ReschedulePolicyError(BookingError):
    """Raised when rescheduling violates the 24-hour advance notice policy."""


def _slot_aligns_with_schedule(slot_dt: datetime, schedule: DoctorSchedule) -> bool:
    """Return True if slot_dt falls inside schedule window and aligns with slot_duration_minutes."""
    slot_t = slot_dt.timetz().replace(tzinfo=None)
    if slot_t < schedule.start_time or slot_t >= schedule.end_time:
        return False

    slot_minutes = slot_t.hour * 60 + slot_t.minute
    start_minutes = schedule.start_time.hour * 60 + schedule.start_time.minute
    end_minutes = schedule.end_time.hour * 60 + schedule.end_time.minute

    if slot_minutes + schedule.slot_duration_minutes > end_minutes:
        return False

    return (slot_minutes - start_minutes) % schedule.slot_duration_minutes == 0


async def _validate_doctor_slot(
    session: AsyncSession,
    doctor_id: uuid.UUID,
    scheduled_at: datetime,
    exclude_appointment_id: uuid.UUID | None = None,
) -> Doctor:
    """Lock doctor row, revalidate schedule/leaves, and check slot availability."""
    if scheduled_at.tzinfo is None:
        scheduled_at = scheduled_at.replace(tzinfo=UTC)

    if scheduled_at <= datetime.now(UTC):
        raise SlotUnavailableError("Appointment slot must be in the future.")

    # Row-level lock on Doctor serializes concurrent bookings for the same doctor
    doctor_stmt = select(Doctor).where(Doctor.id == doctor_id).with_for_update()
    doctor = (await session.execute(doctor_stmt)).scalar_one_or_none()
    if doctor is None:
        raise SlotUnavailableError("Doctor not found.")
    if doctor.verification_status != DoctorVerificationStatus.APPROVED:
        raise SlotUnavailableError("Doctor account is not approved for consultations.")

    # Check leave on target date
    leave_stmt = select(DoctorLeave).where(
        and_(
            DoctorLeave.doctor_id == doctor_id,
            DoctorLeave.leave_date == scheduled_at.date(),
        )
    )
    if (await session.execute(leave_stmt)).scalar_one_or_none() is not None:
        raise SlotUnavailableError("Doctor is on leave on the selected date.")

    # Check active weekly schedule
    sched_stmt = select(DoctorSchedule).where(
        and_(
            DoctorSchedule.doctor_id == doctor_id,
            DoctorSchedule.day_of_week == scheduled_at.weekday(),
            DoctorSchedule.is_active.is_(True),
        )
    )
    schedules = (await session.execute(sched_stmt)).scalars().all()
    if not any(_slot_aligns_with_schedule(scheduled_at, s) for s in schedules):
        raise SlotUnavailableError("Selected time is outside the doctor's active schedule.")

    # Revalidate no active appointment exists in that exact slot
    conflict_filters = [
        Appointment.doctor_id == doctor_id,
        Appointment.scheduled_at == scheduled_at,
        Appointment.status.in_([AppointmentStatus.SCHEDULED, AppointmentStatus.IN_PROGRESS]),
    ]
    if exclude_appointment_id is not None:
        conflict_filters.append(Appointment.id != exclude_appointment_id)

    existing = (await session.execute(select(Appointment.id).where(and_(*conflict_filters)))).scalar_one_or_none()
    if existing is not None:
        raise SlotAlreadyBookedError("This slot has already been booked.")

    return doctor


async def book_appointment_transactional(
    session: AsyncSession,
    *,
    patient_id: uuid.UUID,
    doctor_id: uuid.UUID,
    scheduled_at: datetime,
    appointment_type: str = "Consultation",
    reason: str | None = None,
    actor_user_id: uuid.UUID | None = None,
    actor_role: str = "patient",
) -> Appointment:
    """Book an appointment atomically using FOR UPDATE locking and partial unique index protection."""
    if scheduled_at.tzinfo is None:
        scheduled_at = scheduled_at.replace(tzinfo=UTC)

    patient = (await session.execute(select(Patient).where(Patient.id == patient_id))).scalar_one_or_none()
    if patient is None:
        raise BookingError("Patient profile not found.")

    doctor = await _validate_doctor_slot(session, doctor_id, scheduled_at)

    appointment = Appointment(
        hospital_id=doctor.hospital_id,
        patient_id=patient.id,
        doctor_id=doctor.id,
        scheduled_at=scheduled_at,
        status=AppointmentStatus.SCHEDULED,
        appointment_type=appointment_type,
        reason=reason,
    )
    session.add(appointment)

    try:
        await session.flush()
    except IntegrityError as exc:
        await session.rollback()
        raise SlotAlreadyBookedError("This slot was just booked by another patient.") from exc

    session.add(
        AuditLog(
            hospital_id=doctor.hospital_id,
            actor_user_id=actor_user_id or patient.user_id,
            actor_role=actor_role,
            action="APPOINTMENT_BOOKED",
            entity_type="appointment",
            entity_id=str(appointment.id),
            details={"doctor_id": str(doctor.id), "scheduled_at": scheduled_at.isoformat()},
        )
    )
    await session.commit()
    await session.refresh(appointment)
    return appointment


async def reschedule_appointment_transactional(
    session: AsyncSession,
    *,
    appointment_id: uuid.UUID,
    new_scheduled_at: datetime,
    actor_user_id: uuid.UUID,
    actor_role: str,
) -> Appointment:
    """Reschedule an appointment atomically, enforcing the 24-hour advance notice rule."""
    if new_scheduled_at.tzinfo is None:
        new_scheduled_at = new_scheduled_at.replace(tzinfo=UTC)

    stmt = select(Appointment).where(Appointment.id == appointment_id).with_for_update()
    appointment = (await session.execute(stmt)).scalar_one_or_none()
    if appointment is None:
        raise BookingError("Appointment not found.")

    if appointment.status != AppointmentStatus.SCHEDULED:
        raise ReschedulePolicyError("Only scheduled appointments can be rescheduled.")

    if appointment.scheduled_at - datetime.now(UTC) < timedelta(hours=24):
        raise ReschedulePolicyError("Cannot reschedule when less than 24 hours remain.")

    await _validate_doctor_slot(
        session,
        appointment.doctor_id,
        new_scheduled_at,
        exclude_appointment_id=appointment.id,
    )

    old_time = appointment.scheduled_at.isoformat()
    appointment.scheduled_at = new_scheduled_at

    try:
        await session.flush()
    except IntegrityError as exc:
        await session.rollback()
        raise SlotAlreadyBookedError("Target slot is already booked.") from exc

    session.add(
        AuditLog(
            hospital_id=appointment.hospital_id,
            actor_user_id=actor_user_id,
            actor_role=actor_role,
            action="APPOINTMENT_RESCHEDULED",
            entity_type="appointment",
            entity_id=str(appointment.id),
            details={"old_scheduled_at": old_time, "new_scheduled_at": new_scheduled_at.isoformat()},
        )
    )
    await session.commit()
    await session.refresh(appointment)
    return appointment
