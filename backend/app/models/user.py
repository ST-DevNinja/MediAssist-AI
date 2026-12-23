"""User, Patient, Doctor, and Admin ORM models with strict RBAC and constraints."""

import enum
import uuid
from datetime import date, datetime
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
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, SoftDeleteMixin, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.appointment import Appointment, DoctorSchedule
    from app.models.hospital import Department, Hospital


class UserRole(enum.StrEnum):
    PATIENT = "patient"
    DOCTOR = "doctor"
    ADMIN = "admin"


class DoctorVerificationStatus(enum.StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class User(UUIDPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    """Authentication identity table for patients, doctors, and hospital admins."""

    __tablename__ = "users"
    __table_args__ = (
        Index("ix_users_role_active", "role", "is_active"),
    )

    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    username: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        Enum(UserRole, name="user_role_enum", native_enum=False),
        nullable=False,
    )
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True, index=True)
    avatar_initials: Mapped[str] = mapped_column(String(8), default="MA", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    patient_profile: Mapped["Patient | None"] = relationship(
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    doctor_profile: Mapped["Doctor | None"] = relationship(
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    admin_profile: Mapped["Admin | None"] = relationship(
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )


class Patient(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Clinical patient profile linked 1-to-1 with User."""

    __tablename__ = "patients"
    __table_args__ = (
        CheckConstraint("health_score >= 0 AND health_score <= 100", name="patient_health_score_range"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    hospital_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospitals.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    mrn: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    gender: Mapped[str | None] = mapped_column(String(30), nullable=True)
    city: Mapped[str] = mapped_column(String(100), default="Islamabad", nullable=False, index=True)
    blood_group: Mapped[str | None] = mapped_column(String(10), nullable=True)
    cnic: Mapped[str | None] = mapped_column(String(20), nullable=True)
    allergies: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    chronic_conditions: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    emergency_contact: Mapped[str | None] = mapped_column(String(120), nullable=True)
    health_score: Mapped[int] = mapped_column(Integer, default=80, nullable=False)

    user: Mapped["User"] = relationship(back_populates="patient_profile")
    appointments: Mapped[list["Appointment"]] = relationship(back_populates="patient")


class Doctor(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Verified specialist / consultant profile scoped to a Hospital & Department."""

    __tablename__ = "doctors"
    __table_args__ = (
        CheckConstraint("fee_pkr >= 0", name="doctor_fee_non_negative"),
        CheckConstraint("experience_yrs >= 0", name="doctor_exp_non_negative"),
        CheckConstraint("rating >= 0 AND rating <= 5", name="doctor_rating_range"),
        Index("ix_doctors_hospital_dept_status", "hospital_id", "department_id", "verification_status"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    hospital_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospitals.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    department_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("departments.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    specialty: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    qualification: Mapped[str] = mapped_column(String(200), default="MBBS, FCPS", nullable=False)
    pmdc_license: Mapped[str] = mapped_column(String(60), unique=True, nullable=False, index=True)
    practice_type: Mapped[str] = mapped_column(String(60), default="Hospital", nullable=False)
    city: Mapped[str] = mapped_column(String(100), default="Islamabad", nullable=False, index=True)
    room: Mapped[str | None] = mapped_column(String(120), nullable=True)
    fee_pkr: Mapped[int] = mapped_column(Integer, default=2000, nullable=False)
    experience_yrs: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    rating: Mapped[float] = mapped_column(Float, default=4.8, nullable=False)
    verification_status: Mapped[DoctorVerificationStatus] = mapped_column(
        Enum(DoctorVerificationStatus, name="doctor_verification_status_enum", native_enum=False),
        default=DoctorVerificationStatus.PENDING,
        nullable=False,
    )
    available_today: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    bio: Mapped[str | None] = mapped_column(Text, nullable=True)

    user: Mapped["User"] = relationship(back_populates="doctor_profile")
    hospital: Mapped["Hospital"] = relationship(back_populates="doctors")
    department: Mapped["Department | None"] = relationship(back_populates="doctors")
    schedules: Mapped[list["DoctorSchedule"]] = relationship(
        back_populates="doctor",
        cascade="all, delete-orphan",
    )
    appointments: Mapped[list["Appointment"]] = relationship(back_populates="doctor")


class Admin(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Hospital Administrator scoped to a Hospital tenant."""

    __tablename__ = "admins"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    hospital_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospitals.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    permission_level: Mapped[str] = mapped_column(String(40), default="hospital_admin", nullable=False)

    user: Mapped["User"] = relationship(back_populates="admin_profile")
    hospital: Mapped["Hospital"] = relationship(back_populates="admins")


class EmailOTP(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Stores 6-digit email verification OTP codes with expiry."""

    __tablename__ = "email_otps"
    __table_args__ = (
        Index("ix_email_otps_email_created", "email", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    otp_code: Mapped[str] = mapped_column(String(10), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
