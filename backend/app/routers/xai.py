"""XAI Evidence, RAG Protocol Inspection, and Hospital Audit Trail endpoints for Doctors & Admins."""

import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import require_role
from app.models import Admin, AuditLog, Doctor, DocumentCategory, UploadedDocument, User, UserRole
from app.services.ml_service import predict_heart_disease
from app.services.rag_service import search_hospital_kb

router = APIRouter(prefix="/xai", tags=["Explainable AI & Evidence"])


class KbDocSummary(BaseModel):
    id: uuid.UUID
    title: str
    file_name: str
    ingestion_status: str
    chunk_count: int
    faiss_index_name: str | None = None


class AuditEntryOut(BaseModel):
    id: uuid.UUID
    actor_role: str
    action: str
    entity_type: str
    entity_id: str | None = None
    details: dict[str, Any]
    created_at: datetime


class XaiEvidenceResponse(BaseModel):
    hospital_id: uuid.UUID
    kb_documents: list[KbDocSummary]
    audit_logs: list[AuditEntryOut]
    rag_hits: list[dict[str, Any]]


class HeartDiseasePredictRequest(BaseModel):
    age: int = 52
    sex_male: int = 1
    systolic_bp: int = 145
    cholesterol_ldl: int = 210
    fasting_glucose: float = 142.0
    heart_rate: int = 88
    bmi: float = 27.4
    chest_pain_exertional: int = 1
    smoker: int = 0
    diabetes: int = 1
    cp: int | None = None
    exang: int | None = None
    restecg: int | None = None
    oldpeak: float | None = None


class HeartDiseasePredictResponse(BaseModel):
    risk_probability: float
    risk_percent: float
    risk_tier: str
    predicted_condition: str
    shap_contributions: list[dict[str, Any]]
    model_metrics: dict[str, Any]


@router.get("/evidence", response_model=XaiEvidenceResponse)
async def get_xai_evidence(
    query: str | None = Query(None, description="Optional live FAISS RAG query"),
    current_user: User = Depends(require_role(UserRole.DOCTOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> XaiEvidenceResponse:
    """Return indexed FAISS knowledge-base docs, optional RAG hits, and hospital audit logs."""
    hospital_id: uuid.UUID | None = None
    if current_user.role == UserRole.DOCTOR:
        hospital_id = (
            await db.execute(select(Doctor.hospital_id).where(Doctor.user_id == current_user.id))
        ).scalar_one_or_none()
    elif current_user.role == UserRole.ADMIN:
        hospital_id = (
            await db.execute(select(Admin.hospital_id).where(Admin.user_id == current_user.id))
        ).scalar_one_or_none()

    if hospital_id is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Staff hospital scope not found.")

    docs = (
        await db.execute(
            select(UploadedDocument)
            .where(
                UploadedDocument.hospital_id == hospital_id,
                UploadedDocument.category == DocumentCategory.KNOWLEDGE_BASE,
                UploadedDocument.deleted_at.is_(None),
            )
            .order_by(UploadedDocument.created_at.desc())
        )
    ).scalars().all()

    logs = (
        await db.execute(
            select(AuditLog)
            .where(AuditLog.hospital_id == hospital_id)
            .order_by(AuditLog.created_at.desc())
            .limit(40)
        )
    ).scalars().all()

    rag_hits: list[dict[str, Any]] = []
    if query and query.strip():
        try:
            rag_hits = search_hospital_kb(str(hospital_id), query.strip(), top_k=3)
        except Exception:
            rag_hits = []

    return XaiEvidenceResponse(
        hospital_id=hospital_id,
        kb_documents=[
            KbDocSummary(
                id=d.id,
                title=d.title,
                file_name=d.file_name,
                ingestion_status=d.ingestion_status.value,
                chunk_count=d.chunk_count,
                faiss_index_name=d.faiss_index_name,
            )
            for d in docs
        ],
        audit_logs=[
            AuditEntryOut(
                id=a.id,
                actor_role=a.actor_role,
                action=a.action,
                entity_type=a.entity_type,
                entity_id=a.entity_id,
                details=dict(a.details or {}),
                created_at=a.created_at,
            )
            for a in logs
        ],
        rag_hits=rag_hits,
    )


@router.post("/predict-heart-disease", response_model=HeartDiseasePredictResponse)
async def run_heart_disease_prediction(
    payload: HeartDiseasePredictRequest,
    current_user: User = Depends(require_role(UserRole.DOCTOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> HeartDiseasePredictResponse:
    """Run trained XGBoost Cardiology Heart Disease Risk Predictor + TreeSHAP."""
    result = predict_heart_disease(payload.model_dump())

    hospital_id: uuid.UUID | None = None
    if current_user.role == UserRole.DOCTOR:
        hospital_id = (
            await db.execute(select(Doctor.hospital_id).where(Doctor.user_id == current_user.id))
        ).scalar_one_or_none()
    elif current_user.role == UserRole.ADMIN:
        hospital_id = (
            await db.execute(select(Admin.hospital_id).where(Admin.user_id == current_user.id))
        ).scalar_one_or_none()

    db.add(
        AuditLog(
            hospital_id=hospital_id,
            actor_user_id=current_user.id,
            actor_role=current_user.role.value,
            action="HEART_DISEASE_ML_PREDICTION",
            entity_type="ml_inference",
            details={
                "risk_percent": result["risk_percent"],
                "risk_tier": result["risk_tier"],
                "condition": result["predicted_condition"],
            },
        )
    )
    await db.commit()
    return HeartDiseasePredictResponse(**result)
