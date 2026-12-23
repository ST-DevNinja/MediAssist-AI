"""Hospital Administration, Doctor Verification, Emergency Triage, and Audit Log endpoints."""

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import hash_password, require_role
from app.models import (
    Admin,
    AuditLog,
    Doctor,
    DoctorVerificationStatus,
    FlaggedConversation,
    TriageStatus,
    User,
    UserRole,
)

router = APIRouter(prefix="/admin", tags=["Hospital Administration"])


class DoctorVerifyRequest(BaseModel):
    status: DoctorVerificationStatus


class TriageUpdateRequest(BaseModel):
    status: TriageStatus
    resolution_notes: str | None = None


class PendingDoctorOut(BaseModel):
    doctor_id: uuid.UUID
    user_id: uuid.UUID
    full_name: str
    email: str
    specialty: str
    pmdc_license: str
    verification_status: str


class FlaggedChatOut(BaseModel):
    id: uuid.UUID
    trigger_phrase: str
    reason: str
    severity: str
    status: str
    resolution_notes: str | None = None
    created_at: datetime


class AuditLogOut(BaseModel):
    id: uuid.UUID
    actor_role: str
    action: str
    entity_type: str
    entity_id: str | None = None
    details: dict
    created_at: datetime


class CreateAdminRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=254)
    password: str = Field(..., min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=32)


class AdminUserOut(BaseModel):
    id: uuid.UUID
    full_name: str
    email: str
    phone: str | None = None
    created_at: datetime


async def _get_admin_hospital_id(db: AsyncSession, user: User) -> uuid.UUID:
    adm = (await db.execute(select(Admin).where(Admin.user_id == user.id))).scalar_one_or_none()
    if adm is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin profile not found.")
    return adm.hospital_id


@router.get("/doctors/pending", response_model=list[PendingDoctorOut])
async def list_pending_doctors(
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[PendingDoctorOut]:
    """List doctor applications awaiting verification in this hospital."""
    hospital_id = await _get_admin_hospital_id(db, current_user)
    rows = (
        await db.execute(
            select(Doctor, User)
            .join(User, Doctor.user_id == User.id)
            .where(
                Doctor.hospital_id == hospital_id,
                Doctor.verification_status == DoctorVerificationStatus.PENDING,
            )
        )
    ).all()
    return [
        PendingDoctorOut(
            doctor_id=doc.id,
            user_id=usr.id,
            full_name=usr.full_name,
            email=usr.email,
            specialty=doc.specialty,
            pmdc_license=doc.pmdc_license,
            verification_status=doc.verification_status.value,
        )
        for doc, usr in rows
    ]


@router.patch("/doctors/{doctor_id}/verify", response_model=PendingDoctorOut)
async def verify_doctor_application(
    doctor_id: uuid.UUID,
    payload: DoctorVerifyRequest,
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> PendingDoctorOut:
    """Approve or reject a pending doctor application."""
    hospital_id = await _get_admin_hospital_id(db, current_user)
    row = (
        await db.execute(
            select(Doctor, User)
            .join(User, Doctor.user_id == User.id)
            .where(Doctor.id == doctor_id, Doctor.hospital_id == hospital_id)
        )
    ).one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor application not found.")
    doc, usr = row

    doc.verification_status = payload.status
    usr.is_verified = payload.status == DoctorVerificationStatus.APPROVED
    db.add(
        AuditLog(
            hospital_id=hospital_id,
            actor_user_id=current_user.id,
            actor_role="admin",
            action="DOCTOR_VERIFICATION_UPDATED",
            entity_type="doctor",
            entity_id=str(doc.id),
            details={"status": payload.status.value, "pmdc_license": doc.pmdc_license},
        )
    )
    await db.commit()
    await db.refresh(doc)
    return PendingDoctorOut(
        doctor_id=doc.id,
        user_id=usr.id,
        full_name=usr.full_name,
        email=usr.email,
        specialty=doc.specialty,
        pmdc_license=doc.pmdc_license,
        verification_status=doc.verification_status.value,
    )


@router.get("/flagged-chats", response_model=list[FlaggedChatOut])
async def list_flagged_conversations(
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[FlaggedChatOut]:
    """List emergency/distress flagged conversations for this hospital."""
    hospital_id = await _get_admin_hospital_id(db, current_user)
    rows = (
        await db.execute(
            select(FlaggedConversation)
            .where(FlaggedConversation.hospital_id == hospital_id)
            .order_by(FlaggedConversation.created_at.desc())
        )
    ).scalars().all()
    return [
        FlaggedChatOut(
            id=f.id,
            trigger_phrase=f.trigger_phrase,
            reason=f.reason,
            severity=f.severity.value,
            status=f.status.value,
            resolution_notes=f.resolution_notes,
            created_at=f.created_at,
        )
        for f in rows
    ]


@router.patch("/flagged-chats/{flag_id}", response_model=FlaggedChatOut)
async def resolve_flagged_conversation(
    flag_id: uuid.UUID,
    payload: TriageUpdateRequest,
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> FlaggedChatOut:
    """Update triage status and resolution notes on a flagged conversation."""
    hospital_id = await _get_admin_hospital_id(db, current_user)
    flag = (
        await db.execute(
            select(FlaggedConversation).where(
                FlaggedConversation.id == flag_id,
                FlaggedConversation.hospital_id == hospital_id,
            )
        )
    ).scalar_one_or_none()
    if flag is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Flagged conversation not found.")

    flag.status = payload.status
    flag.resolution_notes = payload.resolution_notes
    flag.resolved_by_user_id = current_user.id
    db.add(
        AuditLog(
            hospital_id=hospital_id,
            actor_user_id=current_user.id,
            actor_role="admin",
            action="TRIAGE_FLAG_UPDATED",
            entity_type="flagged_conversation",
            entity_id=str(flag.id),
            details={"status": payload.status.value},
        )
    )
    await db.commit()
    await db.refresh(flag)
    return FlaggedChatOut(
        id=flag.id,
        trigger_phrase=flag.trigger_phrase,
        reason=flag.reason,
        severity=flag.severity.value,
        status=flag.status.value,
        resolution_notes=flag.resolution_notes,
        created_at=flag.created_at,
    )


@router.get("/audit-logs", response_model=list[AuditLogOut])
async def list_audit_logs(
    action: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[AuditLogOut]:
    """Query immutable audit logs for this hospital."""
    hospital_id = await _get_admin_hospital_id(db, current_user)
    stmt = select(AuditLog).where(AuditLog.hospital_id == hospital_id)
    if action:
        stmt = stmt.where(AuditLog.action == action.strip())
    rows = (await db.execute(stmt.order_by(AuditLog.created_at.desc()).limit(limit))).scalars().all()
    return [
        AuditLogOut(
            id=a.id,
            actor_role=a.actor_role,
            action=a.action,
            entity_type=a.entity_type,
            entity_id=a.entity_id,
            details=dict(a.details or {}),
            created_at=a.created_at,
        )
        for a in rows
    ]


@router.get("/admins", response_model=list[AdminUserOut])
async def list_hospital_admins(
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[AdminUserOut]:
    """List all admin accounts assigned to this hospital."""
    hospital_id = await _get_admin_hospital_id(db, current_user)
    rows = (
        await db.execute(
            select(Admin, User)
            .join(User, Admin.user_id == User.id)
            .where(Admin.hospital_id == hospital_id)
            .order_by(Admin.created_at.desc())
        )
    ).all()
    return [
        AdminUserOut(
            id=user.id,
            full_name=user.full_name,
            email=user.email,
            phone=user.phone,
            created_at=user.created_at,
        )
        for _, user in rows
    ]


@router.post("/admins", response_model=AdminUserOut, status_code=status.HTTP_201_CREATED)
async def create_hospital_admin(
    payload: CreateAdminRequest,
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> AdminUserOut:
    """Allow an existing logged-in Admin to provision a new Admin account."""
    hospital_id = await _get_admin_hospital_id(db, current_user)
    email_norm = payload.email.strip().lower()
    if "@" not in email_norm or "." not in email_norm.split("@")[-1]:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid email format.")
    username_norm = email_norm.split("@")[0]

    dup = (
        await db.execute(select(User).where(or_(User.email == email_norm, User.username == username_norm)))
    ).scalar_one_or_none()
    if dup is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email or username already exists.",
        )

    initials = "".join(w[0] for w in payload.full_name.split() if w)[:2].upper() or "AD"
    new_user = User(
        email=email_norm,
        username=username_norm,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role=UserRole.ADMIN,
        phone=payload.phone.strip() if payload.phone else None,
        avatar_initials=initials,
        is_active=True,
        is_verified=True,
    )
    db.add(new_user)
    await db.flush()

    db.add(Admin(user_id=new_user.id, hospital_id=hospital_id))
    db.add(
        AuditLog(
            hospital_id=hospital_id,
            actor_user_id=current_user.id,
            actor_role=UserRole.ADMIN.value,
            action="admin.create",
            entity_type="user",
            entity_id=str(new_user.id),
            details={"created_email": email_norm, "created_by": current_user.email},
        )
    )
    await db.commit()
    await db.refresh(new_user)
    return AdminUserOut(
        id=new_user.id,
        full_name=new_user.full_name,
        email=new_user.email,
        phone=new_user.phone,
        created_at=new_user.created_at,
    )
