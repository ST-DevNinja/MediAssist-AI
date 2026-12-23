"""Doctor directory, schedule management, and real-time slot computation endpoints."""

import uuid
from datetime import UTC, date, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import require_role
from app.models import (
    Appointment,
    AppointmentStatus,
    Doctor,
    DoctorLeave,
    DoctorSchedule,
    DoctorVerificationStatus,
    Hospital,
    User,
    UserRole,
)

router = APIRouter(prefix="/doctors", tags=["Doctors & Schedules"])


class DoctorOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    name: str
    hospital_id: uuid.UUID
    hospital_name: str
    specialty: str
    qualification: str
    pmdc_license: str
    practice_type: str
    city: str
    room: str | None = None
    fee_pkr: int
    experience_yrs: int
    rating: float
    available_today: bool
    verification_status: str


class ScheduleCreateRequest(BaseModel):
    day_of_week: int = Field(..., ge=0, le=6)
    start_time: time
    end_time: time
    slot_duration_minutes: int = Field(30, ge=10, le=120)


class ScheduleOut(BaseModel):
    id: uuid.UUID
    day_of_week: int
    start_time: time
    end_time: time
    slot_duration_minutes: int
    is_active: bool


@router.get("", response_model=list[DoctorOut])
async def list_doctors(
    city: str | None = Query(None),
    specialty: str | None = Query(None),
    hospital_id: uuid.UUID | None = Query(None),
    search: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
) -> list[DoctorOut]:
    """Search and filter approved doctors across hospitals."""
    stmt = (
        select(Doctor, User.full_name, Hospital.name)
        .join(User, Doctor.user_id == User.id)
        .join(Hospital, Doctor.hospital_id == Hospital.id)
        .where(
            Doctor.verification_status == DoctorVerificationStatus.APPROVED,
            User.is_active.is_(True),
            User.deleted_at.is_(None),
        )
    )
    if city:
        stmt = stmt.where(Doctor.city.ilike(f"%{city.strip()}%"))
    if specialty:
        stmt = stmt.where(Doctor.specialty.ilike(f"%{specialty.strip()}%"))
    if hospital_id:
        stmt = stmt.where(Doctor.hospital_id == hospital_id)
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                User.full_name.ilike(term),
                Doctor.specialty.ilike(term),
                Hospital.name.ilike(term),
            )
        )

    rows = (await db.execute(stmt.order_by(Doctor.rating.desc()))).all()
    return [
        DoctorOut(
            id=doc.id,
            user_id=doc.user_id,
            name=full_name,
            hospital_id=doc.hospital_id,
            hospital_name=hosp_name,
            specialty=doc.specialty,
            qualification=doc.qualification,
            pmdc_license=doc.pmdc_license,
            practice_type=doc.practice_type,
            city=doc.city,
            room=doc.room,
            fee_pkr=doc.fee_pkr,
            experience_yrs=doc.experience_yrs,
            rating=doc.rating,
            available_today=doc.available_today,
            verification_status=doc.verification_status.value,
        )
        for doc, full_name, hosp_name in rows
    ]


@router.get("/{doctor_id}/slots", response_model=list[str])
async def get_available_slots(
    doctor_id: uuid.UUID,
    target_date: date = Query(...),
    db: AsyncSession = Depends(get_db),
) -> list[str]:
    """Compute available ISO-8601 UTC slots for a doctor on a given date."""
    doc = (await db.execute(select(Doctor).where(Doctor.id == doctor_id))).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")

    on_leave = (
        await db.execute(
            select(DoctorLeave.id).where(
                DoctorLeave.doctor_id == doctor_id,
                DoctorLeave.leave_date == target_date,
            )
        )
    ).scalar_one_or_none()
    if on_leave is not None:
        return []

    schedules = (
        await db.execute(
            select(DoctorSchedule).where(
                DoctorSchedule.doctor_id == doctor_id,
                DoctorSchedule.day_of_week == target_date.weekday(),
                DoctorSchedule.is_active.is_(True),
            )
        )
    ).scalars().all()
    if not schedules:
        return []

    day_start = datetime.combine(target_date, time.min, tzinfo=UTC)
    day_end = day_start + timedelta(days=1)
    booked_rows = (
        await db.execute(
            select(Appointment.scheduled_at).where(
                Appointment.doctor_id == doctor_id,
                Appointment.scheduled_at >= day_start,
                Appointment.scheduled_at < day_end,
                Appointment.status.in_(
                    [AppointmentStatus.SCHEDULED, AppointmentStatus.IN_PROGRESS]
                ),
            )
        )
    ).scalars().all()
    booked_set = {dt.astimezone(UTC).replace(second=0, microsecond=0) for dt in booked_rows}

    now_utc = datetime.now(UTC)
    available: list[str] = []
    for sched in schedules:
        cursor = datetime.combine(target_date, sched.start_time, tzinfo=UTC)
        end_dt = datetime.combine(target_date, sched.end_time, tzinfo=UTC)
        step = timedelta(minutes=sched.slot_duration_minutes)
        while cursor + step <= end_dt:
            if cursor > now_utc and cursor not in booked_set:
                available.append(cursor.isoformat())
            cursor += step

    return sorted(available)


@router.get("/me/schedules", response_model=list[ScheduleOut])
async def get_my_schedules(
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: AsyncSession = Depends(get_db),
) -> list[ScheduleOut]:
    """List weekly availability windows for the logged-in doctor."""
    doctor = (
        await db.execute(select(Doctor).where(Doctor.user_id == current_user.id))
    ).scalar_one_or_none()
    if doctor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor profile not found.")

    rows = (
        await db.execute(
            select(DoctorSchedule)
            .where(DoctorSchedule.doctor_id == doctor.id)
            .order_by(DoctorSchedule.day_of_week, DoctorSchedule.start_time)
        )
    ).scalars().all()
    return [
        ScheduleOut(
            id=s.id,
            day_of_week=s.day_of_week,
            start_time=s.start_time,
            end_time=s.end_time,
            slot_duration_minutes=s.slot_duration_minutes,
            is_active=s.is_active,
        )
        for s in rows
    ]


@router.post("/me/schedules", response_model=ScheduleOut, status_code=status.HTTP_201_CREATED)
async def upsert_my_schedule(
    payload: ScheduleCreateRequest,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: AsyncSession = Depends(get_db),
) -> ScheduleOut:
    """Create a weekly schedule window for the logged-in doctor."""
    if payload.end_time <= payload.start_time:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="end_time must be after start_time.",
        )
    doctor = (
        await db.execute(select(Doctor).where(Doctor.user_id == current_user.id))
    ).scalar_one_or_none()
    if doctor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor profile not found.")

    existing = (
        await db.execute(
            select(DoctorSchedule).where(
                and_(
                    DoctorSchedule.doctor_id == doctor.id,
                    DoctorSchedule.day_of_week == payload.day_of_week,
                    DoctorSchedule.start_time == payload.start_time,
                )
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        existing.end_time = payload.end_time
        existing.slot_duration_minutes = payload.slot_duration_minutes
        existing.is_active = True
        sched = existing
    else:
        sched = DoctorSchedule(
            hospital_id=doctor.hospital_id,
            doctor_id=doctor.id,
            day_of_week=payload.day_of_week,
            start_time=payload.start_time,
            end_time=payload.end_time,
            slot_duration_minutes=payload.slot_duration_minutes,
            is_active=True,
        )
        db.add(sched)

    await db.commit()
    await db.refresh(sched)
    return ScheduleOut(
        id=sched.id,
        day_of_week=sched.day_of_week,
        start_time=sched.start_time,
        end_time=sched.end_time,
        slot_duration_minutes=sched.slot_duration_minutes,
        is_active=sched.is_active,
    )
