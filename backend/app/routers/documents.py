"""Uploaded document storage (PostgreSQL metadata) + separate FAISS KB indexing endpoints."""

import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models import (
    Admin,
    AuditLog,
    Doctor,
    DocumentCategory,
    IngestionStatus,
    Patient,
    UploadedDocument,
    User,
    UserRole,
)
from app.services.rag_service import chunk_text, index_document_chunks

router = APIRouter(prefix="/documents", tags=["Documents & Knowledge Base"])


class DocumentOut(BaseModel):
    id: uuid.UUID
    hospital_id: uuid.UUID
    title: str
    file_name: str
    category: str
    ingestion_status: str
    chunk_count: int
    faiss_index_name: str | None = None


async def _resolve_user_hospital(db: AsyncSession, user: User) -> uuid.UUID:
    if user.role == UserRole.PATIENT:
        row = (await db.execute(select(Patient.hospital_id).where(Patient.user_id == user.id))).scalar_one_or_none()
    elif user.role == UserRole.DOCTOR:
        row = (await db.execute(select(Doctor.hospital_id).where(Doctor.user_id == user.id))).scalar_one_or_none()
    else:
        row = (await db.execute(select(Admin.hospital_id).where(Admin.user_id == user.id))).scalar_one_or_none()
    return row or uuid.UUID(settings.DEFAULT_HOSPITAL_ID)


def _extract_text_from_bytes(file_name: str, raw_bytes: bytes) -> str:
    lower = file_name.lower()
    if lower.endswith(".pdf"):
        try:
            import io

            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(raw_bytes))
            return "\n".join(page.extract_text() or "" for page in reader.pages)
        except Exception:
            return ""
    return raw_bytes.decode("utf-8", errors="ignore")


@router.get("", response_model=list[DocumentOut])
async def list_documents(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[DocumentOut]:
    """List uploaded documents scoped to the user's hospital."""
    hospital_id = await _resolve_user_hospital(db, current_user)
    rows = (
        await db.execute(
            select(UploadedDocument)
            .where(UploadedDocument.hospital_id == hospital_id, UploadedDocument.deleted_at.is_(None))
            .order_by(UploadedDocument.created_at.desc())
        )
    ).scalars().all()
    return [
        DocumentOut(
            id=d.id,
            hospital_id=d.hospital_id,
            title=d.title,
            file_name=d.file_name,
            category=d.category.value,
            ingestion_status=d.ingestion_status.value,
            chunk_count=d.chunk_count,
            faiss_index_name=d.faiss_index_name,
        )
        for d in rows
    ]


@router.post("/upload", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
async def upload_document(
    title: str = Form(...),
    category: DocumentCategory = Form(DocumentCategory.KNOWLEDGE_BASE),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DocumentOut:
    """Upload a document, persist metadata in PostgreSQL, and index KB docs into FAISS."""
    if category == DocumentCategory.KNOWLEDGE_BASE and current_user.role not in (UserRole.ADMIN, UserRole.DOCTOR):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins or doctors can upload Knowledge Base documents.",
        )

    hospital_id = await _resolve_user_hospital(db, current_user)
    raw_bytes = await file.read()
    safe_name = Path(file.filename or "document.txt").name
    target_dir = Path(settings.DATA_DIR) / "raw" / str(hospital_id)
    target_dir.mkdir(parents=True, exist_ok=True)
    saved_path = target_dir / f"{uuid.uuid4()}_{safe_name}"
    saved_path.write_bytes(raw_bytes)

    doc = UploadedDocument(
        hospital_id=hospital_id,
        uploaded_by_user_id=current_user.id,
        title=title.strip(),
        file_name=safe_name,
        file_path=str(saved_path),
        mime_type=file.content_type or "application/octet-stream",
        file_size_bytes=len(raw_bytes),
        category=category,
        ingestion_status=IngestionStatus.PENDING,
        faiss_index_name=f"{hospital_id}.index" if category == DocumentCategory.KNOWLEDGE_BASE else None,
    )
    db.add(doc)
    await db.flush()

    if category == DocumentCategory.KNOWLEDGE_BASE:
        extracted = _extract_text_from_bytes(safe_name, raw_bytes)
        chunks = chunk_text(extracted)
        if chunks:
            doc.chunk_count = index_document_chunks(str(hospital_id), doc.title, chunks)
            doc.ingestion_status = IngestionStatus.INDEXED
        else:
            doc.ingestion_status = IngestionStatus.FAILED

    db.add(
        AuditLog(
            hospital_id=hospital_id,
            actor_user_id=current_user.id,
            actor_role=current_user.role.value,
            action="DOCUMENT_UPLOADED",
            entity_type="uploaded_document",
            entity_id=str(doc.id),
            details={"title": doc.title, "category": category.value, "chunks": doc.chunk_count},
        )
    )
    await db.commit()
    await db.refresh(doc)
    return DocumentOut(
        id=doc.id,
        hospital_id=doc.hospital_id,
        title=doc.title,
        file_name=doc.file_name,
        category=doc.category.value,
        ingestion_status=doc.ingestion_status.value,
        chunk_count=doc.chunk_count,
        faiss_index_name=doc.faiss_index_name,
    )
