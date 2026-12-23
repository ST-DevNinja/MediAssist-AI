"""Patient EHR endpoints: vitals, prescriptions, lab reports with strict IDOR protection."""

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user, require_role
from app.models import (
    Admin,
    Appointment,
    AuditLog,
    Doctor,
    LabReport,
    Patient,
    Prescription,
    User,
    UserRole,
    VitalRecord,
)

router = APIRouter(prefix="/patients", tags=["Patient EHR & Records"])


class VitalCreateRequest(BaseModel):
    systolic_bp: int = Field(..., ge=40, le=300)
    diastolic_bp: int = Field(..., ge=20, le=200)
    heart_rate: int = Field(..., ge=20, le=250)
    temperature_f: float = Field(98.6, ge=90.0, le=112.0)
    blood_glucose_mgdl: float | None = Field(None, ge=20.0, le=1000.0)
    bmi: float | None = Field(None, ge=10.0, le=80.0)


class VitalOut(BaseModel):
    id: uuid.UUID
    systolic_bp: int
    diastolic_bp: int
    heart_rate: int
    temperature_f: float
    blood_glucose_mgdl: float | None = None
    bmi: float | None = None
    recorded_at: datetime


class PrescriptionCreateRequest(BaseModel):
    brand_name: str = Field(..., min_length=2, max_length=150)
    generic_name: str = Field(..., min_length=2, max_length=150)
    dosage: str = Field(..., min_length=1, max_length=100)
    instructions: str = Field(..., min_length=2)
    appointment_id: uuid.UUID | None = None


class PrescriptionOut(BaseModel):
    id: uuid.UUID
    brand_name: str
    generic_name: str
    dosage: str
    instructions: str
    doctor_name: str
    is_active: bool


class LabReportOut(BaseModel):
    id: uuid.UUID
    test_name: str
    result_summary: str
    verified_by: str
    reported_at: datetime


class PatientRecordsResponse(BaseModel):
    patient_id: uuid.UUID
    full_name: str
    mrn: str
    city: str
    blood_group: str | None = None
    allergies: list[str]
    chronic_conditions: list[str]
    health_score: int
    vitals: list[VitalOut]
    prescriptions: list[PrescriptionOut]
    lab_reports: list[LabReportOut]


async def _load_patient_records(db: AsyncSession, patient: Patient, full_name: str) -> PatientRecordsResponse:
    vitals = (
        await db.execute(
            select(VitalRecord)
            .where(VitalRecord.patient_id == patient.id)
            .order_by(VitalRecord.recorded_at.desc())
            .limit(20)
        )
    ).scalars().all()

    rx_rows = (
        await db.execute(
            select(Prescription, User.full_name)
            .join(Doctor, Prescription.doctor_id == Doctor.id)
            .join(User, Doctor.user_id == User.id)
            .where(Prescription.patient_id == patient.id)
            .order_by(Prescription.created_at.desc())
        )
    ).all()

    labs = (
        await db.execute(
            select(LabReport)
            .where(LabReport.patient_id == patient.id)
            .order_by(LabReport.reported_at.desc())
        )
    ).scalars().all()

    return PatientRecordsResponse(
        patient_id=patient.id,
        full_name=full_name,
        mrn=patient.mrn,
        city=patient.city,
        blood_group=patient.blood_group,
        allergies=list(patient.allergies or []),
        chronic_conditions=list(patient.chronic_conditions or []),
        health_score=patient.health_score,
        vitals=[
            VitalOut(
                id=v.id,
                systolic_bp=v.systolic_bp,
                diastolic_bp=v.diastolic_bp,
                heart_rate=v.heart_rate,
                temperature_f=v.temperature_f,
                blood_glucose_mgdl=v.blood_glucose_mgdl,
                bmi=v.bmi,
                recorded_at=v.recorded_at,
            )
            for v in vitals
        ],
        prescriptions=[
            PrescriptionOut(
                id=rx.id,
                brand_name=rx.brand_name,
                generic_name=rx.generic_name,
                dosage=rx.dosage,
                instructions=rx.instructions,
                doctor_name=doc_name,
                is_active=rx.is_active,
            )
            for rx, doc_name in rx_rows
        ],
        lab_reports=[
            LabReportOut(
                id=lab.id,
                test_name=lab.test_name,
                result_summary=lab.result_summary,
                verified_by=lab.verified_by,
                reported_at=lab.reported_at,
            )
            for lab in labs
        ],
    )


@router.get("/me/records", response_model=PatientRecordsResponse)
async def get_my_records(
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: AsyncSession = Depends(get_db),
) -> PatientRecordsResponse:
    """Retrieve EHR records for the currently logged-in patient."""
    patient = (
        await db.execute(select(Patient).where(Patient.user_id == current_user.id))
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient profile not found.")
    return await _load_patient_records(db, patient, current_user.full_name)


@router.post("/me/vitals", response_model=VitalOut, status_code=status.HTTP_201_CREATED)
async def log_my_vitals(
    payload: VitalCreateRequest,
    current_user: User = Depends(require_role(UserRole.PATIENT)),
    db: AsyncSession = Depends(get_db),
) -> VitalOut:
    """Log a new vital sign reading for the logged-in patient."""
    patient = (
        await db.execute(select(Patient).where(Patient.user_id == current_user.id))
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient profile not found.")

    vital = VitalRecord(
        hospital_id=patient.hospital_id,
        patient_id=patient.id,
        recorded_by_user_id=current_user.id,
        systolic_bp=payload.systolic_bp,
        diastolic_bp=payload.diastolic_bp,
        heart_rate=payload.heart_rate,
        temperature_f=payload.temperature_f,
        blood_glucose_mgdl=payload.blood_glucose_mgdl,
        bmi=payload.bmi,
    )
    db.add(vital)
    await db.commit()
    await db.refresh(vital)
    return VitalOut(
        id=vital.id,
        systolic_bp=vital.systolic_bp,
        diastolic_bp=vital.diastolic_bp,
        heart_rate=vital.heart_rate,
        temperature_f=vital.temperature_f,
        blood_glucose_mgdl=vital.blood_glucose_mgdl,
        bmi=vital.bmi,
        recorded_at=vital.recorded_at,
    )


@router.get("/{patient_id}/records", response_model=PatientRecordsResponse)
async def get_patient_records_for_staff(
    patient_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PatientRecordsResponse:
    """Retrieve a patient's records (authorized for the patient, assigned doctor, or hospital admin)."""
    row = (
        await db.execute(
            select(Patient, User.full_name)
            .join(User, Patient.user_id == User.id)
            .where(Patient.id == patient_id)
        )
    ).one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")
    patient, full_name = row

    if current_user.role == UserRole.PATIENT:
        if patient.user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")
    elif current_user.role == UserRole.DOCTOR:
        doctor = (await db.execute(select(Doctor).where(Doctor.user_id == current_user.id))).scalar_one_or_none()
        if doctor is None:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Doctor profile not found.")
        has_rel = (
            await db.execute(
                select(Appointment.id)
                .where(Appointment.doctor_id == doctor.id, Appointment.patient_id == patient.id)
                .limit(1)
            )
        ).scalar_one_or_none()
        if has_rel is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Patient is not assigned to your consultation queue.",
            )
    elif current_user.role == UserRole.ADMIN:
        adm = (await db.execute(select(Admin).where(Admin.user_id == current_user.id))).scalar_one_or_none()
        if adm is None or adm.hospital_id != patient.hospital_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cross-tenant access denied.")

    return await _load_patient_records(db, patient, full_name)


@router.post("/{patient_id}/prescriptions", response_model=PrescriptionOut, status_code=status.HTTP_201_CREATED)
async def prescribe_medication(
    patient_id: uuid.UUID,
    payload: PrescriptionCreateRequest,
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
    db: AsyncSession = Depends(get_db),
) -> PrescriptionOut:
    """Create a prescription for an assigned patient with audit logging."""
    doctor = (await db.execute(select(Doctor).where(Doctor.user_id == current_user.id))).scalar_one_or_none()
    if doctor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor profile not found.")

    patient = (await db.execute(select(Patient).where(Patient.id == patient_id))).scalar_one_or_none()
    if patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")

    has_rel = (
        await db.execute(
            select(Appointment.id)
            .where(Appointment.doctor_id == doctor.id, Appointment.patient_id == patient.id)
            .limit(1)
        )
    ).scalar_one_or_none()
    if has_rel is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot prescribe for a patient not in your consultation queue.",
        )

    rx = Prescription(
        hospital_id=doctor.hospital_id,
        patient_id=patient.id,
        doctor_id=doctor.id,
        appointment_id=payload.appointment_id,
        brand_name=payload.brand_name.strip(),
        generic_name=payload.generic_name.strip(),
        dosage=payload.dosage.strip(),
        instructions=payload.instructions.strip(),
    )
    db.add(rx)
    db.add(
        AuditLog(
            hospital_id=doctor.hospital_id,
            actor_user_id=current_user.id,
            actor_role="doctor",
            action="PRESCRIPTION_CREATED",
            entity_type="prescription",
            details={"patient_id": str(patient.id), "brand_name": rx.brand_name, "generic": rx.generic_name},
        )
    )
    await db.commit()
    await db.refresh(rx)
    return PrescriptionOut(
        id=rx.id,
        brand_name=rx.brand_name,
        generic_name=rx.generic_name,
        dosage=rx.dosage,
        instructions=rx.instructions,
        doctor_name=current_user.full_name,
        is_active=rx.is_active,
    )
