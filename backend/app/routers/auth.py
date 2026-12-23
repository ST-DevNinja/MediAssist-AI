"""Authentication endpoints: register, login, refresh, and current user profile."""

import secrets
import uuid
from datetime import UTC, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.models import (
    Admin,
    AuditLog,
    Doctor,
    DoctorSchedule,
    DoctorVerificationStatus,
    EmailOTP,
    Hospital,
    Patient,
    User,
    UserRole,
)
from app.schemas.auth import (
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    ResendOtpRequest,
    TokenResponse,
    UserProfileResponse,
    VerifyOtpRequest,
)
from app.services.email_service import send_otp_email

router = APIRouter(prefix="/auth", tags=["Authentication"])


async def _build_user_profile(db: AsyncSession, user: User) -> UserProfileResponse:
    """Hydrate role-specific profile IDs (patient_id / doctor_id / hospital_id)."""
    hospital_id: uuid.UUID | None = None
    patient_id: uuid.UUID | None = None
    doctor_id: uuid.UUID | None = None
    mrn: str | None = None
    city: str | None = None
    specialty: str | None = None
    pmdc_license: str | None = None
    verification_status: str | None = None

    if user.role == UserRole.PATIENT:
        pat = (await db.execute(select(Patient).where(Patient.user_id == user.id))).scalar_one_or_none()
        if pat:
            patient_id = pat.id
            hospital_id = pat.hospital_id
            mrn = pat.mrn
            city = pat.city
    elif user.role == UserRole.DOCTOR:
        doc = (await db.execute(select(Doctor).where(Doctor.user_id == user.id))).scalar_one_or_none()
        if doc:
            doctor_id = doc.id
            hospital_id = doc.hospital_id
            city = doc.city
            specialty = doc.specialty
            pmdc_license = doc.pmdc_license
            verification_status = doc.verification_status.value
    elif user.role == UserRole.ADMIN:
        adm = (await db.execute(select(Admin).where(Admin.user_id == user.id))).scalar_one_or_none()
        if adm:
            hospital_id = adm.hospital_id

    return UserProfileResponse(
        id=user.id,
        email=user.email,
        username=user.username,
        full_name=user.full_name,
        role=user.role,
        phone=user.phone,
        avatar_initials=user.avatar_initials,
        is_active=user.is_active,
        is_verified=user.is_verified,
        hospital_id=hospital_id,
        patient_id=patient_id,
        doctor_id=doctor_id,
        mrn=mrn,
        city=city,
        specialty=specialty,
        pmdc_license=pmdc_license,
        doctor_verification_status=verification_status,
    )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register_user(payload: RegisterRequest, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    """Register a new Patient or Doctor (doctors start as PENDING admin verification)."""
    if payload.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin accounts cannot be self-registered.",
        )

    email_norm = payload.email.strip().lower()
    username_norm = (payload.username or email_norm.split("@")[0]).strip().lower()

    existing = (
        await db.execute(
            select(User).where(or_(User.email == email_norm, User.username == username_norm))
        )
    ).scalar_one_or_none()
    if existing is not None:
        if existing.is_verified:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email or username already exists.",
            )
        # Clean up stale unverified registration so user can re-register and get a fresh OTP
        await db.execute(delete(EmailOTP).where(EmailOTP.user_id == existing.id))
        doc_row = (await db.execute(select(Doctor).where(Doctor.user_id == existing.id))).scalar_one_or_none()
        if doc_row is not None:
            await db.execute(delete(DoctorSchedule).where(DoctorSchedule.doctor_id == doc_row.id))
            await db.execute(delete(Doctor).where(Doctor.id == doc_row.id))
        await db.execute(delete(Patient).where(Patient.user_id == existing.id))
        await db.execute(delete(User).where(User.id == existing.id))
        await db.flush()

    target_hospital_id = payload.hospital_id or uuid.UUID(settings.DEFAULT_HOSPITAL_ID)
    hospital = (await db.execute(select(Hospital).where(Hospital.id == target_hospital_id))).scalar_one_or_none()
    if hospital is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found.")

    if payload.role == UserRole.DOCTOR:
        if not payload.pmdc_license or not payload.pmdc_license.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="PMDC license number is required for doctor registration.",
            )
        dup_pmdc = (
            await db.execute(select(Doctor).where(Doctor.pmdc_license == payload.pmdc_license.strip()))
        ).scalar_one_or_none()
        if dup_pmdc is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A doctor with this PMDC license is already registered.",
            )

    initials = "".join(w[0] for w in payload.full_name.split() if w)[:2].upper() or "MA"
    user = User(
        email=email_norm,
        username=username_norm,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role=payload.role,
        phone=payload.phone,
        avatar_initials=initials,
        is_active=True,
        is_verified=False,
    )
    db.add(user)
    await db.flush()

    if payload.role == UserRole.PATIENT:
        mrn = f"MRN #{str(uuid.uuid4().int)[:5]}"
        db.add(
            Patient(
                user_id=user.id,
                hospital_id=hospital.id,
                mrn=mrn,
                city=payload.city,
            )
        )
    else:
        new_doc = Doctor(
            user_id=user.id,
            hospital_id=hospital.id,
            specialty=payload.specialty or "General Medicine",
            qualification=payload.qualification or "MBBS",
            pmdc_license=payload.pmdc_license.strip(),  # type: ignore[union-attr]
            practice_type=payload.practice_type,
            city=payload.city,
            fee_pkr=payload.fee_pkr,
            verification_status=DoctorVerificationStatus.PENDING,
        )
        db.add(new_doc)
        await db.flush()
        for dow in range(5):
            db.add(
                DoctorSchedule(
                    hospital_id=hospital.id,
                    doctor_id=new_doc.id,
                    day_of_week=dow,
                    start_time=time(9, 0),
                    end_time=time(17, 0),
                    slot_duration_minutes=30,
                    is_active=True,
                )
            )

    otp_code = f"{100000 + secrets.randbelow(900000)}"
    db.add(
        EmailOTP(
            user_id=user.id,
            email=user.email,
            otp_code=otp_code,
            expires_at=datetime.now(UTC) + timedelta(minutes=settings.OTP_EXPIRE_MINUTES),
        )
    )

    db.add(
        AuditLog(
            hospital_id=hospital.id,
            actor_user_id=user.id,
            actor_role=user.role.value,
            action="USER_REGISTERED",
            entity_type="user",
            entity_id=str(user.id),
            details={"role": user.role.value, "email": user.email},
        )
    )
    await db.commit()
    await db.refresh(user)

    delivery = await send_otp_email(user.email, user.full_name, otp_code)
    profile = await _build_user_profile(db, user)
    return TokenResponse(
        access_token=create_access_token(user),
        refresh_token=create_refresh_token(user),
        user=profile,
        otp_required=True,
        otp_delivery=delivery,
        dev_otp=otp_code if delivery == "dev_console" else None,
    )


@router.post("/verify-otp", response_model=TokenResponse)
async def verify_registration_otp(
    payload: VerifyOtpRequest,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    """Verify the 6-digit email OTP and activate login access for the newly registered user."""
    email_norm = payload.email.strip().lower()
    user = (
        await db.execute(select(User).where(User.email == email_norm, User.deleted_at.is_(None)))
    ).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

    now = datetime.now(UTC)
    otp_row = (
        await db.execute(
            select(EmailOTP)
            .where(
                EmailOTP.user_id == user.id,
                EmailOTP.otp_code == payload.otp_code.strip(),
                EmailOTP.consumed_at.is_(None),
                EmailOTP.expires_at >= now,
            )
            .order_by(EmailOTP.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()

    if otp_row is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired OTP code.",
        )

    otp_row.consumed_at = now
    user.is_verified = True
    db.add(
        AuditLog(
            actor_user_id=user.id,
            actor_role=user.role.value,
            action="EMAIL_OTP_VERIFIED",
            entity_type="user",
            entity_id=str(user.id),
            details={"email": user.email},
        )
    )
    await db.commit()
    await db.refresh(user)

    profile = await _build_user_profile(db, user)
    return TokenResponse(
        access_token=create_access_token(user),
        refresh_token=create_refresh_token(user),
        user=profile,
        otp_required=False,
    )


@router.post("/resend-otp")
async def resend_registration_otp(
    payload: ResendOtpRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, str | None]:
    """Generate and send a fresh 6-digit OTP to the user's email."""
    email_norm = payload.email.strip().lower()
    user = (
        await db.execute(select(User).where(User.email == email_norm, User.deleted_at.is_(None)))
    ).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

    otp_code = f"{100000 + secrets.randbelow(900000)}"
    db.add(
        EmailOTP(
            user_id=user.id,
            email=user.email,
            otp_code=otp_code,
            expires_at=datetime.now(UTC) + timedelta(minutes=settings.OTP_EXPIRE_MINUTES),
        )
    )
    await db.commit()
    delivery = await send_otp_email(user.email, user.full_name, otp_code)
    return {
        "status": "sent",
        "otp_delivery": delivery,
        "dev_otp": otp_code if delivery == "dev_console" else None,
    }


@router.post("/login", response_model=TokenResponse)
async def login_user(payload: LoginRequest, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    """Authenticate by email or username and return JWT access + refresh tokens."""
    ident = payload.identifier.strip().lower()
    user = (
        await db.execute(
            select(User).where(
                or_(User.email == ident, User.username == ident),
                User.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()

    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email/username or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended. Contact hospital administration.",
        )
    if not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email not verified. Please enter the 6-digit OTP sent to your email.",
        )

    user.last_login_at = datetime.now(UTC)
    await db.commit()

    profile = await _build_user_profile(db, user)
    return TokenResponse(
        access_token=create_access_token(user),
        refresh_token=create_refresh_token(user),
        user=profile,
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh_tokens(payload: RefreshRequest, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    """Issue a new access + refresh token pair from a valid refresh token."""
    claims = decode_token(payload.refresh_token, expected_type="refresh")
    user_id = uuid.UUID(claims["sub"])
    user = (
        await db.execute(select(User).where(User.id == user_id, User.deleted_at.is_(None)))
    ).scalar_one_or_none()
    if user is None or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid user session.")

    profile = await _build_user_profile(db, user)
    return TokenResponse(
        access_token=create_access_token(user),
        refresh_token=create_refresh_token(user),
        user=profile,
    )


@router.get("/me", response_model=UserProfileResponse)
async def get_me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserProfileResponse:
    """Return the authenticated user's profile and role-specific IDs."""
    return await _build_user_profile(db, current_user)
