"""Transactional appointment booking, rescheduling, cancellation, and listing routes."""

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user, require_role
from app.models import (
    Admin,
    Appointment,
    AppointmentStatus,
    AuditLog,
    Doctor,
    Hospital,
    Patient,
    User,
    UserRole,
)
from app.services.booking_service import (
    BookingError,
    ReschedulePolicyError,
    SlotAlreadyBookedError,
    SlotUnavailableError,
    book_appointment_transactional,
    reschedule_appointment_transactional,
)

router = APIRouter(prefix="/appointments", tags=["Appointments"])


class BookAppointmentRequest(BaseModel):
    doctor_id: uuid.UUID
    scheduled_at: datetime
    appointment_type: str = Field("Consultation", max_length=100)
    reason: str | None = None


class RescheduleRequest(BaseModel):
    new_scheduled_at: datetime


class CancelRequest(BaseModel):
    cancellation_reason: str = Field(..., min_length=3, max_length=500)


class StatusUpdateRequest(BaseModel):
    status: AppointmentStatus
    clinical_notes: str | None = None


class AppointmentOut(BaseModel):
    id: uuid.UUID
    hospital_id: uuid.UUID
    hospital_name: str
    patient_id: uuid.UUID
    patient_name: str
    doctor_id: uuid.UUID
    doctor_name: str
    specialty: str
    scheduled_at: datetime
    duration_minutes: int
    status: str
    appointment_type: str
    reason: str | None = None
    cancellation_reason: str | None = None
    clinical_notes: str | None = None
    no_show_probability: float
    no_show_risk: str


async def _serialize_appointments(db: AsyncSession, rows: list[Appointment]) -> list[AppointmentOut]:
    if not rows:
        return []

    hosp_ids = {a.hospital_id for a in rows}
    pat_ids = {a.patient_id for a in rows}
    doc_ids = {a.doctor_id for a in rows}

    hosp_map = dict(
        (await db.execute(select(Hospital.id, Hospital.name).where(Hospital.id.in_(hosp_ids)))).all()
    )
    pat_map = dict(
        (
            await db.execute(
                select(Patient.id, User.full_name)
                .join(User, Patient.user_id == User.id)
                .where(Patient.id.in_(pat_ids))
            )
        ).all()
    )
    doc_rows = (
        await db.execute(
            select(Doctor.id, User.full_name, Doctor.specialty)
            .join(User, Doctor.user_id == User.id)
            .where(Doctor.id.in_(doc_ids))
        )
    ).all()
    doc_map = {doc_id: (name, spec) for doc_id, name, spec in doc_rows}

    result: list[AppointmentOut] = []
    for apt in rows:
        doc_name, spec = doc_map.get(apt.doctor_id, ("Unknown Doctor", "General"))
        result.append(
            AppointmentOut(
                id=apt.id,
                hospital_id=apt.hospital_id,
                hospital_name=hosp_map.get(apt.hospital_id, "Hospital"),
                patient_id=apt.patient_id,
                patient_name=pat_map.get(apt.patient_id, "Patient"),
                doctor_id=apt.doctor_id,
                doctor_name=doc_name,
                specialty=spec,
                scheduled_at=apt.scheduled_at,
                duration_minutes=apt.duration_minutes,
                status=apt.status.value,
                appointment_type=apt.appointment_type,
                reason=apt.reason,
                cancellation_reason=apt.cancellation_reason,
                clinical_notes=apt.clinical_notes,
                no_show_probability=apt.no_show_probability,
                no_show_risk=apt.no_show_risk.value,
            )
        )
    return result


@router.get("", response_model=list[AppointmentOut])
async def list_my_appointments(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[AppointmentOut]:
    """List appointments strictly scoped to the authenticated user's role & tenant."""
    stmt = select(Appointment)
    if current_user.role == UserRole.PATIENT:
        pat = (await db.execute(select(Patient).where(Patient.user_id == current_user.id))).scalar_one_or_none()
        if pat is None:
            return []
        stmt = stmt.where(Appointment.patient_id == pat.id)
    elif current_user.role == UserRole.DOCTOR:
        doc = (await db.execute(select(Doctor).where(Doctor.user_id == current_user.id))).scalar_one_or_none()
        if doc is None:
            return []
        stmt = stmt.where(Appointment.doctor_id == doc.id)
    elif current_user.role == UserRole.ADMIN:
        adm = (await db.execute(select(Admin).where(Admin.user_id == current_user.id))).scalar_one_or_none()
        if adm is None:
            return []
        stmt = stmt.where(Appointment.hospital_id == adm.hospital_id)

    rows = (await db.execute(stmt.order_by(Appointment.scheduled_at.asc()))).scalars().all()
    return await _serialize_appointments(db, list(rows))


@router.post("", response_model=AppointmentOut, status_code=status.HTTP_201_CREATED)
async def book_appointment(
    payload: BookAppointmentRequest,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: AsyncSession = Depends(get_db),
) -> AppointmentOut:
    """Book an appointment atomically with slot revalidation and double-booking prevention."""
    patient = (
        await db.execute(select(Patient).where(Patient.user_id == current_user.id))
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient profile not found.")

    try:
        apt = await book_appointment_transactional(
            db,
            patient_id=patient.id,
            doctor_id=payload.doctor_id,
            scheduled_at=payload.scheduled_at,
            appointment_type=payload.appointment_type,
            reason=payload.reason,
            actor_user_id=current_user.id,
            actor_role=current_user.role.value,
        )
    except SlotAlreadyBookedError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except (SlotUnavailableError, BookingError) as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    serialized = await _serialize_appointments(db, [apt])
    return serialized[0]


@router.patch("/{appointment_id}/reschedule", response_model=AppointmentOut)
async def reschedule_appointment(
    appointment_id: uuid.UUID,
    payload: RescheduleRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AppointmentOut:
    """Reschedule an appointment (enforces ownership and 24-hour notice rule)."""
    apt = (await db.execute(select(Appointment).where(Appointment.id == appointment_id))).scalar_one_or_none()
    if apt is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")

    if current_user.role == UserRole.PATIENT:
        pat = (await db.execute(select(Patient).where(Patient.user_id == current_user.id))).scalar_one_or_none()
        if pat is None or apt.patient_id != pat.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")
    elif current_user.role == UserRole.DOCTOR:
        doc = (await db.execute(select(Doctor).where(Doctor.user_id == current_user.id))).scalar_one_or_none()
        if doc is None or apt.doctor_id != doc.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")

    try:
        updated = await reschedule_appointment_transactional(
            db,
            appointment_id=appointment_id,
            new_scheduled_at=payload.new_scheduled_at,
            actor_user_id=current_user.id,
            actor_role=current_user.role.value,
        )
    except SlotAlreadyBookedError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except (ReschedulePolicyError, SlotUnavailableError, BookingError) as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    serialized = await _serialize_appointments(db, [updated])
    return serialized[0]


@router.patch("/{appointment_id}/cancel", response_model=AppointmentOut)
async def cancel_appointment(
    appointment_id: uuid.UUID,
    payload: CancelRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AppointmentOut:
    """Cancel a scheduled appointment with mandatory reason and audit log."""
    apt = (
        await db.execute(select(Appointment).where(Appointment.id == appointment_id).with_for_update())
    ).scalar_one_or_none()
    if apt is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")

    if current_user.role == UserRole.PATIENT:
        pat = (await db.execute(select(Patient).where(Patient.user_id == current_user.id))).scalar_one_or_none()
        if pat is None or apt.patient_id != pat.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")
    elif current_user.role == UserRole.DOCTOR:
        doc = (await db.execute(select(Doctor).where(Doctor.user_id == current_user.id))).scalar_one_or_none()
        if doc is None or apt.doctor_id != doc.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")

    if apt.status in (AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Cannot cancel an appointment with status '{apt.status.value}'.",
        )

    apt.status = AppointmentStatus.CANCELLED
    apt.cancellation_reason = payload.cancellation_reason.strip()
    db.add(
        AuditLog(
            hospital_id=apt.hospital_id,
            actor_user_id=current_user.id,
            actor_role=current_user.role.value,
            action="APPOINTMENT_CANCELLED",
            entity_type="appointment",
            entity_id=str(apt.id),
            details={"reason": apt.cancellation_reason},
        )
    )
    await db.commit()
    await db.refresh(apt)

    serialized = await _serialize_appointments(db, [apt])
    return serialized[0]


@router.patch("/{appointment_id}/status", response_model=AppointmentOut)
async def update_appointment_status(
    appointment_id: uuid.UUID,
    payload: StatusUpdateRequest,
    current_user: User = Depends(require_role(UserRole.DOCTOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> AppointmentOut:
    """Update consultation status and optional clinical notes (Doctor/Admin)."""
    apt = (
        await db.execute(select(Appointment).where(Appointment.id == appointment_id).with_for_update())
    ).scalar_one_or_none()
    if apt is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")

    if current_user.role == UserRole.DOCTOR:
        doc = (await db.execute(select(Doctor).where(Doctor.user_id == current_user.id))).scalar_one_or_none()
        if doc is None or apt.doctor_id != doc.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")

    apt.status = payload.status
    if payload.clinical_notes is not None:
        apt.clinical_notes = payload.clinical_notes
    db.add(
        AuditLog(
            hospital_id=apt.hospital_id,
            actor_user_id=current_user.id,
            actor_role=current_user.role.value,
            action="APPOINTMENT_STATUS_UPDATED",
            entity_type="appointment",
            entity_id=str(apt.id),
            details={"status": payload.status.value},
        )
    )
    await db.commit()
    await db.refresh(apt)

    serialized = await _serialize_appointments(db, [apt])
    return serialized[0]
