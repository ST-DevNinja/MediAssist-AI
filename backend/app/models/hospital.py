"""Multi-tenant Hospital and clinical Department ORM models."""

import uuid
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, ForeignKey, Index, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, SoftDeleteMixin, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.document import UploadedDocument
    from app.models.user import Admin, Doctor


class Hospital(UUIDPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    """Tenant root representing a hospital or clinical network."""

    __tablename__ = "hospitals"

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    city: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    emergency_phone: Mapped[str] = mapped_column(String(30), default="1122", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    departments: Mapped[list["Department"]] = relationship(
        back_populates="hospital",
        cascade="all, delete-orphan",
    )
    doctors: Mapped[list["Doctor"]] = relationship(back_populates="hospital")
    admins: Mapped[list["Admin"]] = relationship(back_populates="hospital")
    documents: Mapped[list["UploadedDocument"]] = relationship(back_populates="hospital")


class Department(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Clinical specialty department scoped to a Hospital."""

    __tablename__ = "departments"
    __table_args__ = (
        UniqueConstraint("hospital_id", "name", name="uq_department_hospital_name"),
        Index("ix_departments_hospital_active", "hospital_id", "is_active"),
    )

    hospital_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospitals.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    hospital: Mapped["Hospital"] = relationship(back_populates="departments")
    doctors: Mapped[list["Doctor"]] = relationship(back_populates="department")
