"""PostgreSQL integration tests for relational schema, slot validation, and concurrency."""

import asyncio
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import delete, select

from app.core.database import async_session_maker
from app.models import (
    Appointment,
    AuditLog,
    Doctor,
    Patient,
    User,
)
from app.services.booking_service import (
    SlotAlreadyBookedError,
    SlotUnavailableError,
    book_appointment_transactional,
)


def _next_weekday_slot(hour: int = 14, minute: int = 0) -> datetime:
    """Return a future weekday UTC timestamp within Dr. Ali's 09:00-17:00 schedule."""
    candidate = (datetime.now(UTC) + timedelta(days=5)).replace(
        hour=hour, minute=minute, second=0, microsecond=0
    )
    while candidate.weekday() >= 5:
        candidate += timedelta(days=1)
    return candidate


@pytest.mark.asyncio
async def test_seeded_relational_entities_exist() -> None:
    """Verifies seeded Hospital, Patient, Doctor, and Admin exist in PostgreSQL."""
    async with async_session_maker() as session:
        patient_user = (
            await session.execute(select(User).where(User.email == "ahmed@mediassist.pk"))
        ).scalar_one_or_none()
        doctor_user = (
            await session.execute(select(User).where(User.email == "dr.ali@mediassist.pk"))
        ).scalar_one_or_none()
        admin_user = (
            await session.execute(select(User).where(User.email == "admin@mediassistai"))
        ).scalar_one_or_none()

        assert patient_user is not None
        assert doctor_user is not None
        assert admin_user is not None


@pytest.mark.asyncio
async def test_booking_rejects_outside_schedule() -> None:
    """Verifies slot revalidation rejects times outside doctor's active schedule."""
    async with async_session_maker() as session:
        patient = (await session.execute(select(Patient))).scalars().first()
        doctor = (await session.execute(select(Doctor))).scalars().first()
        assert patient is not None and doctor is not None

        late_night_slot = _next_weekday_slot(hour=22, minute=0)
        with pytest.raises(SlotUnavailableError):
            await book_appointment_transactional(
                session,
                patient_id=patient.id,
                doctor_id=doctor.id,
                scheduled_at=late_night_slot,
            )


@pytest.mark.asyncio
async def test_concurrent_double_booking_prevented() -> None:
    """Verifies two concurrent booking requests for the same slot allow only 1 winner."""
    async with async_session_maker() as session:
        patient = (await session.execute(select(Patient))).scalars().first()
        doctor = (await session.execute(select(Doctor))).scalars().first()
        assert patient is not None and doctor is not None
        patient_id = patient.id
        doctor_id = doctor.id

    target_slot = _next_weekday_slot(hour=15, minute=30)

    async def attempt_book() -> Appointment:
        async with async_session_maker() as s:
            return await book_appointment_transactional(
                s,
                patient_id=patient_id,
                doctor_id=doctor_id,
                scheduled_at=target_slot,
                reason="Concurrency safety test",
            )

    results = await asyncio.gather(attempt_book(), attempt_book(), return_exceptions=True)

    successes = [r for r in results if isinstance(r, Appointment)]
    conflicts = [r for r in results if isinstance(r, SlotAlreadyBookedError)]

    try:
        assert len(successes) == 1
        assert len(conflicts) == 1
    finally:
        # Clean up test appointment & audit entries
        async with async_session_maker() as cleanup:
            for apt in successes:
                await cleanup.execute(
                    delete(AuditLog).where(AuditLog.entity_id == str(apt.id))
                )
                await cleanup.execute(delete(Appointment).where(Appointment.id == apt.id))
            await cleanup.commit()
