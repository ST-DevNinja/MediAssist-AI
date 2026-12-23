"""DoctorSchedule, DoctorLeave, and Appointment ORM models with double-booking protection."""

import enum
import uuid
from datetime import date, datetime, time
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Time,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.user import Doctor, Patient


class AppointmentStatus(enum.StrEnum):
    SCHEDULED = "scheduled"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    NO_SHOW = "no_show"


class NoShowRiskTier(enum.StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class DoctorSchedule(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Recurring weekly clinic/hospital availability window for a doctor."""

    __tablename__ = "doctor_schedules"
    __table_args__ = (
        CheckConstraint("day_of_week >= 0 AND day_of_week <= 6", name="schedule_day_range"),
        CheckConstraint("end_time > start_time", name="schedule_time_order"),
        CheckConstraint("slot_duration_minutes >= 10 AND slot_duration_minutes <= 120", name="schedule_slot_duration"),
        UniqueConstraint("doctor_id", "day_of_week", "start_time", name="uq_doctor_schedule_window"),
        Index("ix_doctor_schedules_doctor_active", "doctor_id", "is_active"),
    )

    hospital_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospitals.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    doctor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("doctors.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    day_of_week: Mapped[int] = mapped_column(Integer, nullable=False)  # 0=Monday .. 6=Sunday
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    slot_duration_minutes: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    doctor: Mapped["Doctor"] = relationship(back_populates="schedules")


class DoctorLeave(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Specific dates when a doctor is unavailable (vacation/conference/leave)."""

    __tablename__ = "doctor_leaves"
    __table_args__ = (
        UniqueConstraint("doctor_id", "leave_date", name="uq_doctor_leave_date"),
    )

    doctor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("doctors.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    leave_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)


class Appointment(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Transactional appointment record with partial unique index preventing double-bookings."""

    __tablename__ = "appointments"
    __table_args__ = (
        CheckConstraint("duration_minutes >= 10 AND duration_minutes <= 180", name="appointment_duration_range"),
        CheckConstraint(
            "no_show_probability >= 0.0 AND no_show_probability <= 1.0",
            name="appointment_noshow_prob_range",
        ),
        # Guarantees no two active bookings can share the same doctor & slot timestamp
        Index(
            "uq_appointments_doctor_slot_active",
            "doctor_id",
            "scheduled_at",
            unique=True,
            postgresql_where=text("status IN ('scheduled', 'in_progress')"),
        ),
        Index("ix_appointments_patient_scheduled", "patient_id", "scheduled_at"),
        Index("ix_appointments_hospital_status", "hospital_id", "status"),
    )

    hospital_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospitals.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    patient_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("patients.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    doctor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("doctors.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    status: Mapped[AppointmentStatus] = mapped_column(
        Enum(AppointmentStatus, name="appointment_status_enum", native_enum=False),
        default=AppointmentStatus.SCHEDULED,
        nullable=False,
    )
    appointment_type: Mapped[str] = mapped_column(String(100), default="Consultation", nullable=False)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    cancellation_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    clinical_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    no_show_probability: Mapped[float] = mapped_column(Float, default=0.10, nullable=False)
    no_show_risk: Mapped[NoShowRiskTier] = mapped_column(
        Enum(NoShowRiskTier, name="noshow_risk_tier_enum", native_enum=False),
        default=NoShowRiskTier.LOW,
        nullable=False,
    )

    patient: Mapped["Patient"] = relationship(back_populates="appointments")
    doctor: Mapped["Doctor"] = relationship(back_populates="appointments")
