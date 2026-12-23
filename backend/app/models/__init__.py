"""Central ORM model registry for Alembic autogenerate and application imports."""

from app.models.appointment import (
    Appointment,
    AppointmentStatus,
    DoctorLeave,
    DoctorSchedule,
    NoShowRiskTier,
)
from app.models.audit import (
    AuditLog,
    ChatMessageRecord,
    ChatSession,
    FlaggedConversation,
    TriageSeverity,
    TriageStatus,
)
from app.models.base import Base
from app.models.clinical import LabReport, Prescription, VitalRecord
from app.models.document import DocumentCategory, IngestionStatus, UploadedDocument
from app.models.hospital import Department, Hospital
from app.models.user import (
    Admin,
    Doctor,
    DoctorVerificationStatus,
    EmailOTP,
    Patient,
    User,
    UserRole,
)

__all__ = [
    "Admin",
    "Appointment",
    "AppointmentStatus",
    "AuditLog",
    "Base",
    "ChatMessageRecord",
    "ChatSession",
    "Department",
    "Doctor",
    "DoctorLeave",
    "DoctorSchedule",
    "DoctorVerificationStatus",
    "DocumentCategory",
    "EmailOTP",
    "FlaggedConversation",
    "Hospital",
    "IngestionStatus",
    "LabReport",
    "NoShowRiskTier",
    "Patient",
    "Prescription",
    "TriageSeverity",
    "TriageStatus",
    "UploadedDocument",
    "User",
    "UserRole",
    "VitalRecord",
]
