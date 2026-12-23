"""Deterministic, idempotent PostgreSQL seeder for MediAssist AI."""

import asyncio
import sys
import uuid
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path

from passlib.context import CryptContext
from sqlalchemy import select

# Ensure backend package is importable when invoked from repo root
ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR / "backend"))

from app.core.config import settings
from app.core.database import async_session_maker, engine
from app.models import (
    Admin,
    Appointment,
    AppointmentStatus,
    AuditLog,
    Department,
    Doctor,
    DoctorSchedule,
    DoctorVerificationStatus,
    DocumentCategory,
    Hospital,
    IngestionStatus,
    LabReport,
    NoShowRiskTier,
    Patient,
    Prescription,
    UploadedDocument,
    User,
    UserRole,
    VitalRecord,
)

pwd_context = CryptContext(schemes=["argon2", "bcrypt"], deprecated="auto")

DEFAULT_HOSPITAL_UUID = uuid.UUID(settings.DEFAULT_HOSPITAL_ID)


async def seed_database() -> None:
    """Seed core hospitals, departments, users, schedules, and sample clinical data."""
    async with async_session_maker() as session:
        # 1. Default Hospital (Faiz Memorial Hospital, Islamabad)
        hospital = (
            await session.execute(select(Hospital).where(Hospital.id == DEFAULT_HOSPITAL_UUID))
        ).scalar_one_or_none()
        if hospital is None:
            hospital = Hospital(
                id=DEFAULT_HOSPITAL_UUID,
                name="Faiz Memorial Hospital",
                slug="faiz-memorial-islamabad",
                city="Islamabad",
                address="Sector F-8/3, Islamabad, Pakistan",
                phone="+92-51-111-222-333",
                emergency_phone="1122",
            )
            session.add(hospital)
            await session.flush()

        # 2. Departments
        dept_names = [
            ("Cardiology", "Heart & vascular diagnostics and interventional care"),
            ("Pulmonology", "Respiratory medicine, asthma, and critical pulmonary care"),
            ("General Medicine", "Internal medicine and primary clinical triage"),
            ("Pediatrics", "Child and adolescent healthcare"),
            ("Dermatology", "Skin, hair, and allergic conditions"),
            ("Neurology", "Brain, spine, and neurological disorders"),
        ]
        dept_map: dict[str, Department] = {}
        for name, desc in dept_names:
            dept = (
                await session.execute(
                    select(Department).where(
                        Department.hospital_id == hospital.id,
                        Department.name == name,
                    )
                )
            ).scalar_one_or_none()
            if dept is None:
                dept = Department(hospital_id=hospital.id, name=name, description=desc)
                session.add(dept)
                await session.flush()
            dept_map[name] = dept

        # 3. Demo Patient (Ahmed Al-Farsi)
        patient_user = (
            await session.execute(select(User).where(User.email == "ahmed@mediassist.pk"))
        ).scalar_one_or_none()
        if patient_user is None:
            patient_user = User(
                email="ahmed@mediassist.pk",
                username="ahmed",
                password_hash=pwd_context.hash("Patient@123"),
                full_name="Ahmed Al-Farsi",
                role=UserRole.PATIENT,
                phone="0300-8547123",
                avatar_initials="AF",
                is_active=True,
                is_verified=True,
            )
            session.add(patient_user)
            await session.flush()

        patient = (
            await session.execute(select(Patient).where(Patient.user_id == patient_user.id))
        ).scalar_one_or_none()
        if patient is None:
            patient = Patient(
                user_id=patient_user.id,
                hospital_id=hospital.id,
                mrn="MRN #78421",
                date_of_birth=date(1974, 5, 14),
                gender="Male",
                city="Islamabad",
                blood_group="O+",
                cnic="61101-9876543-1",
                allergies=["Penicillin"],
                chronic_conditions=["Hypertension", "Type 2 Diabetes"],
                emergency_contact="0300-5551234",
                health_score=87,
            )
            session.add(patient)
            await session.flush()

        # 4. Demo Doctor (Dr. Ali Khan)
        doctor_user = (
            await session.execute(select(User).where(User.email == "dr.ali@mediassist.pk"))
        ).scalar_one_or_none()
        if doctor_user is None:
            doctor_user = User(
                email="dr.ali@mediassist.pk",
                username="dr.ali",
                password_hash=pwd_context.hash("Doctor@123"),
                full_name="Dr. Ali Khan",
                role=UserRole.DOCTOR,
                phone="0321-4455667",
                avatar_initials="AK",
                is_active=True,
                is_verified=True,
            )
            session.add(doctor_user)
            await session.flush()

        doctor = (
            await session.execute(select(Doctor).where(Doctor.user_id == doctor_user.id))
        ).scalar_one_or_none()
        if doctor is None:
            doctor = Doctor(
                user_id=doctor_user.id,
                hospital_id=hospital.id,
                department_id=dept_map["Cardiology"].id,
                specialty="Cardiologist",
                qualification="MBBS, FCPS (Cardiology), FACC",
                pmdc_license="48921-P",
                practice_type="Hospital",
                city="Islamabad",
                room="Room 204, OPD Block",
                fee_pkr=2500,
                experience_yrs=14,
                rating=4.9,
                verification_status=DoctorVerificationStatus.APPROVED,
                available_today=True,
            )
            session.add(doctor)
            await session.flush()

        # 5. Demo Admin
        admin_user = (
            await session.execute(select(User).where(User.email == "admin@mediassist.pk"))
        ).scalar_one_or_none()
        if admin_user is None:
            admin_user = User(
                email="admin@mediassist.pk",
                username="admin",
                password_hash=pwd_context.hash("Admin@123"),
                full_name="Hospital Admin",
                role=UserRole.ADMIN,
                phone="051-111-222-333",
                avatar_initials="HA",
                is_active=True,
                is_verified=True,
            )
            session.add(admin_user)
            await session.flush()

            session.add(
                Admin(
                    user_id=admin_user.id,
                    hospital_id=hospital.id,
                    permission_level="super_admin",
                )
            )

        # 6. Doctor Weekly Schedule (Mon-Fri 09:00-17:00, 30m slots)
        for dow in range(5):
            existing_sched = (
                await session.execute(
                    select(DoctorSchedule).where(
                        DoctorSchedule.doctor_id == doctor.id,
                        DoctorSchedule.day_of_week == dow,
                        DoctorSchedule.start_time == time(9, 0),
                    )
                )
            ).scalar_one_or_none()
            if existing_sched is None:
                session.add(
                    DoctorSchedule(
                        hospital_id=hospital.id,
                        doctor_id=doctor.id,
                        day_of_week=dow,
                        start_time=time(9, 0),
                        end_time=time(17, 0),
                        slot_duration_minutes=30,
                        is_active=True,
                    )
                )

        # 7. Sample Vital, Prescription, LabReport, Appointment, UploadedDocument, AuditLog
        existing_apt = (
            await session.execute(select(Appointment).where(Appointment.patient_id == patient.id))
        ).scalar_one_or_none()
        if existing_apt is None:
            next_day = (datetime.now(UTC) + timedelta(days=2)).replace(
                hour=10, minute=0, second=0, microsecond=0
            )
            while next_day.weekday() >= 5:
                next_day += timedelta(days=1)

            session.add(
                Appointment(
                    hospital_id=hospital.id,
                    patient_id=patient.id,
                    doctor_id=doctor.id,
                    scheduled_at=next_day,
                    duration_minutes=30,
                    status=AppointmentStatus.SCHEDULED,
                    appointment_type="Follow-up Consultation",
                    reason="Hypertension follow-up and ECG evaluation.",
                    no_show_probability=0.12,
                    no_show_risk=NoShowRiskTier.LOW,
                )
            )
            session.add(
                VitalRecord(
                    hospital_id=hospital.id,
                    patient_id=patient.id,
                    recorded_by_user_id=doctor_user.id,
                    systolic_bp=145,
                    diastolic_bp=92,
                    heart_rate=88,
                    temperature_f=98.6,
                    blood_glucose_mgdl=142.0,
                    bmi=27.4,
                )
            )
            session.add(
                Prescription(
                    hospital_id=hospital.id,
                    patient_id=patient.id,
                    doctor_id=doctor.id,
                    brand_name="Lipiget 10mg",
                    generic_name="Atorvastatin",
                    dosage="10mg",
                    instructions="1 tablet at bedtime",
                )
            )
            session.add(
                LabReport(
                    hospital_id=hospital.id,
                    patient_id=patient.id,
                    ordered_by_doctor_id=doctor.id,
                    test_name="12-Lead Electrocardiogram (ECG)",
                    result_summary="Sinus rhythm with borderline ST-changes in lead II",
                    verified_by="Dr. Ali Khan",
                )
            )
            session.add(
                UploadedDocument(
                    hospital_id=hospital.id,
                    uploaded_by_user_id=admin_user.id,
                    title="Faiz Memorial Cardiology Triage SOP",
                    file_name="cardiology_triage_sop.pdf",
                    file_path="data/kb_seed/cardiology_triage_sop.pdf",
                    mime_type="application/pdf",
                    file_size_bytes=0,
                    category=DocumentCategory.KNOWLEDGE_BASE,
                    ingestion_status=IngestionStatus.PENDING,
                    faiss_index_name=f"{hospital.id}.index",
                )
            )
            session.add(
                AuditLog(
                    hospital_id=hospital.id,
                    actor_user_id=admin_user.id,
                    actor_role="admin",
                    action="DATABASE_SEEDED",
                    entity_type="hospital",
                    entity_id=str(hospital.id),
                    details={"seed": "initial_pakistani_hospital_data"},
                )
            )

        await session.commit()
        print("[SUCCESS] MediAssist AI PostgreSQL database seeded successfully.")


async def _run() -> None:
    try:
        await seed_database()
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(_run())
