"""Uploaded documents metadata table (PostgreSQL) synced with separate FAISS vector indices."""

import enum
import uuid
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, Enum, ForeignKey, Index, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, SoftDeleteMixin, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.hospital import Hospital


class DocumentCategory(enum.StrEnum):
    KNOWLEDGE_BASE = "knowledge_base"
    LAB_REPORT = "lab_report"
    PMDC_LICENSE = "pmdc_license"
    PRESCRIPTION_PDF = "prescription_pdf"


class IngestionStatus(enum.StrEnum):
    PENDING = "pending"
    INDEXED = "indexed"
    FAILED = "failed"


class UploadedDocument(UUIDPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    """Stores metadata for uploaded files; vector embeddings remain in separate FAISS files."""

    __tablename__ = "uploaded_documents"
    __table_args__ = (
        CheckConstraint("file_size_bytes >= 0", name="document_size_non_negative"),
        CheckConstraint("chunk_count >= 0", name="document_chunks_non_negative"),
        Index("ix_documents_hospital_category", "hospital_id", "category"),
    )

    hospital_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospitals.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    uploaded_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    file_path: Mapped[str] = mapped_column(Text, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(120), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    category: Mapped[DocumentCategory] = mapped_column(
        Enum(DocumentCategory, name="document_category_enum", native_enum=False),
        nullable=False,
    )
    ingestion_status: Mapped[IngestionStatus] = mapped_column(
        Enum(IngestionStatus, name="document_ingestion_status_enum", native_enum=False),
        default=IngestionStatus.PENDING,
        nullable=False,
    )
    faiss_index_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    chunk_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    extra_metadata: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)

    hospital: Mapped["Hospital"] = relationship(back_populates="documents")
