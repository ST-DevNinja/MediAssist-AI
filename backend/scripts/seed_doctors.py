"""Seed 6 approved doctors in Islamabad & Rawalpindi with Mon-Fri schedules."""

import asyncio
from datetime import time
import uuid

from sqlalchemy import select

from app.core.config import settings
from app.core.database import async_session_maker
from app.core.security import hash_password
from app.models import Doctor, DoctorSchedule, DoctorVerificationStatus, User, UserRole

DOCTORS_DATA = [
    {
        "full_name": "Dr. Ayesha Malik",
        "email": "dr.ayesha@mediassist.pk",
        "username": "dr.ayesha",
        "specialty": "General Physician",
        "qualification": "MBBS, FCPS (Medicine)",
        "pmdc": "PMDC-44120-I",
        "practice_type": "Hospital",
        "city": "Islamabad",
        "fee_pkr": 1800,
    },
    {
        "full_name": "Dr. Hamza Raza",
        "email": "dr.hamza@mediassist.pk",
        "username": "dr.hamza",
        "specialty": "Dermatologist",
        "qualification": "MBBS, FCPS (Dermatology)",
        "pmdc": "PMDC-51209-R",
        "practice_type": "Personal Private Clinic",
        "city": "Rawalpindi",
        "fee_pkr": 2200,
    },
    {
        "full_name": "Dr. Sana Tariq",
        "email": "dr.sana@mediassist.pk",
        "username": "dr.sana",
        "specialty": "Pediatrician",
        "qualification": "MBBS, DCH, FCPS (Pediatrics)",
        "pmdc": "PMDC-48902-I",
        "practice_type": "Hospital",
        "city": "Islamabad",
        "fee_pkr": 2000,
    },
    {
        "full_name": "Dr. Bilal Ahmed",
        "email": "dr.bilal@mediassist.pk",
        "username": "dr.bilal",
        "specialty": "Neurologist",
        "qualification": "MBBS, FCPS (Neurology)",
        "pmdc": "PMDC-39871-R",
        "practice_type": "Hospital",
        "city": "Rawalpindi",
        "fee_pkr": 3000,
    },
    {
        "full_name": "Dr. Usman Farooq",
        "email": "dr.usman@mediassist.pk",
        "username": "dr.usman",
        "specialty": "Orthopedic Surgeon",
        "qualification": "MBBS, MS (Orthopedics)",
        "pmdc": "PMDC-47615-I",
        "practice_type": "Personal Private Clinic",
        "city": "Islamabad",
        "fee_pkr": 2800,
    },
    {
        "full_name": "Dr. Hira Siddiqui",
        "email": "dr.hira@mediassist.pk",
        "username": "dr.hira",
        "specialty": "Gynecologist",
        "qualification": "MBBS, FCPS (Obs & Gynae)",
        "pmdc": "PMDC-53104-R",
        "practice_type": "Hospital",
        "city": "Rawalpindi",
        "fee_pkr": 2500,
    },
    {
        "full_name": "Dr. Kamran Qureshi",
        "email": "dr.kamran@mediassist.pk",
        "username": "dr.kamran",
        "specialty": "Pulmonologist",
        "qualification": "MBBS, FCPS (Pulmonology)",
        "pmdc": "PMDC-60112-I",
        "practice_type": "Hospital",
        "city": "Islamabad",
        "fee_pkr": 2600,
    },
    {
        "full_name": "Dr. Nadia Javed",
        "email": "dr.nadia@mediassist.pk",
        "username": "dr.nadia",
        "specialty": "Gastroenterologist",
        "qualification": "MBBS, FCPS (Gastroenterology)",
        "pmdc": "PMDC-61408-R",
        "practice_type": "Hospital",
        "city": "Rawalpindi",
        "fee_pkr": 2700,
    },
    {
        "full_name": "Dr. Tariq Mehmood",
        "email": "dr.tariq@mediassist.pk",
        "username": "dr.tariq",
        "specialty": "Endocrinologist",
        "qualification": "MBBS, FCPS (Endocrinology)",
        "pmdc": "PMDC-62915-I",
        "practice_type": "Personal Private Clinic",
        "city": "Islamabad",
        "fee_pkr": 2800,
    },
    {
        "full_name": "Dr. Farah Naz",
        "email": "dr.farah@mediassist.pk",
        "username": "dr.farah",
        "specialty": "ENT Specialist",
        "qualification": "MBBS, FCPS (ENT)",
        "pmdc": "PMDC-63440-R",
        "practice_type": "Personal Private Clinic",
        "city": "Rawalpindi",
        "fee_pkr": 2200,
    },
    {
        "full_name": "Dr. Zainab Akram",
        "email": "dr.zainab@mediassist.pk",
        "username": "dr.zainab",
        "specialty": "Ophthalmologist",
        "qualification": "MBBS, FCPS (Ophthalmology)",
        "pmdc": "PMDC-64719-I",
        "practice_type": "Hospital",
        "city": "Islamabad",
        "fee_pkr": 2400,
    },
    {
        "full_name": "Dr. Omar Farooq",
        "email": "dr.omar@mediassist.pk",
        "username": "dr.omar",
        "specialty": "Psychiatrist",
        "qualification": "MBBS, FCPS (Psychiatry)",
        "pmdc": "PMDC-65203-R",
        "practice_type": "Personal Private Clinic",
        "city": "Rawalpindi",
        "fee_pkr": 3200,
    },
    {
        "full_name": "Dr. Salman Haider",
        "email": "dr.salman@mediassist.pk",
        "username": "dr.salman",
        "specialty": "Urologist",
        "qualification": "MBBS, MS (Urology)",
        "pmdc": "PMDC-66801-I",
        "practice_type": "Hospital",
        "city": "Islamabad",
        "fee_pkr": 2900,
    },
]


async def main() -> None:
    hospital_id = uuid.UUID(settings.DEFAULT_HOSPITAL_ID)
    pw_hash = hash_password("Doctor@123")
    added = 0

    async with async_session_maker() as db:
        for item in DOCTORS_DATA:
            existing = (
                await db.execute(select(User).where(User.email == item["email"]))
            ).scalar_one_or_none()
            if existing is not None:
                continue

            initials = "".join(w[0] for w in item["full_name"].replace("Dr. ", "").split() if w)[:2].upper()
            user = User(
                email=item["email"],
                username=item["username"],
                password_hash=pw_hash,
                full_name=item["full_name"],
                role=UserRole.DOCTOR,
                avatar_initials=initials or "DR",
                is_active=True,
                is_verified=True,
            )
            db.add(user)
            await db.flush()

            doc = Doctor(
                user_id=user.id,
                hospital_id=hospital_id,
                specialty=item["specialty"],
                qualification=item["qualification"],
                pmdc_license=item["pmdc"],
                practice_type=item["practice_type"],
                city=item["city"],
                fee_pkr=item["fee_pkr"],
                verification_status=DoctorVerificationStatus.APPROVED,
            )
            db.add(doc)
            await db.flush()

            for dow in range(5):
                db.add(
                    DoctorSchedule(
                        hospital_id=hospital_id,
                        doctor_id=doc.id,
                        day_of_week=dow,
                        start_time=time(9, 0),
                        end_time=time(17, 0),
                        slot_duration_minutes=30,
                        is_active=True,
                    )
                )
            added += 1

        await db.commit()
        print(f"Seeded {added} approved Islamabad/Rawalpindi doctors.")


if __name__ == "__main__":
    asyncio.run(main())
