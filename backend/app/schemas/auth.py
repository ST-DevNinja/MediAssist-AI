"""Authentication and user profile schemas."""

import uuid

from pydantic import BaseModel, Field

from app.models.user import UserRole


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: str = Field(..., min_length=3, max_length=255)
    username: str | None = Field(None, min_length=2, max_length=80)
    password: str = Field(..., min_length=6, max_length=128)
    role: UserRole = UserRole.PATIENT
    phone: str | None = Field(None, max_length=30)
    city: str = Field("Islamabad", max_length=100)
    hospital_id: uuid.UUID | None = None
    # Doctor-specific fields
    specialty: str | None = Field(None, max_length=120)
    qualification: str | None = Field(None, max_length=200)
    pmdc_license: str | None = Field(None, max_length=60)
    practice_type: str = Field("Hospital", max_length=60)
    fee_pkr: int = Field(2000, ge=0)


class LoginRequest(BaseModel):
    identifier: str = Field(..., description="Email or username")
    password: str = Field(..., min_length=1)


class RefreshRequest(BaseModel):
    refresh_token: str


class UserProfileResponse(BaseModel):
    id: uuid.UUID
    email: str
    username: str
    full_name: str
    role: UserRole
    phone: str | None = None
    avatar_initials: str
    is_active: bool
    is_verified: bool
    hospital_id: uuid.UUID | None = None
    patient_id: uuid.UUID | None = None
    doctor_id: uuid.UUID | None = None
    mrn: str | None = None
    city: str | None = None
    specialty: str | None = None
    pmdc_license: str | None = None
    doctor_verification_status: str | None = None


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserProfileResponse
    otp_required: bool = False
    otp_delivery: str | None = None
    dev_otp: str | None = None


class VerifyOtpRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    otp_code: str = Field(..., min_length=6, max_length=6)


class ResendOtpRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
