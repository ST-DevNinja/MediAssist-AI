"""Seed comprehensive clinical & hospital SOP documents into PostgreSQL + FAISS."""

import asyncio
from pathlib import Path
import uuid

from sqlalchemy import select

from app.core.config import settings
from app.core.database import async_session_maker
from app.models import DocumentCategory, IngestionStatus, UploadedDocument, User, UserRole
from app.services.rag_service import chunk_text, index_document_chunks

KB_DOCS: list[tuple[str, str, str]] = [
    (
        "Hypertension & Blood Pressure Management Guideline",
        "hypertension_management_guideline.txt",
        """Hypertension Clinical Protocol (Adult Outpatient Care)
Normal blood pressure is below 120/80 mmHg. Elevated BP is 120-129/<80 mmHg. Stage 1 hypertension is 130-139 or 80-89 mmHg; Stage 2 is >=140 or >=90 mmHg.
Hypertensive Crisis Warning: If systolic BP >= 180 mmHg or diastolic BP >= 120 mmHg WITH chest pain, shortness of breath, severe headache, vision changes, or numbness, treat as a medical emergency and call Rescue 1122 immediately.
Lifestyle & Dietary Guidance: Limit sodium intake below 2,300 mg/day (ideally 1,500 mg/day), adopt DASH diet (fruits, vegetables, whole grains, low-fat dairy), engage in 150 minutes/week of moderate aerobic activity, avoid tobacco, and monitor home BP twice daily before morning and evening doses.
Follow-up: Patients starting antihypertensives (ACE inhibitors, ARBs, CCBs, or thiazides) require a Cardiology or Internal Medicine review within 2 to 4 weeks with renal function and electrolyte check.""",
    ),
    (
        "Type 2 Diabetes & Blood Glucose Protocol",
        "diabetes_endocrinology_protocol.txt",
        """Diabetes & Glycemic Control Protocol
Diagnostic Targets: Normal fasting plasma glucose < 100 mg/dL; Prediabetes 100-125 mg/dL; Diabetes >= 126 mg/dL or HbA1c >= 6.5%. For most non-pregnant adults with diabetes, target HbA1c < 7.0%, pre-meal glucose 80-130 mg/dL, and 2-hour post-meal glucose < 180 mg/dL.
Hypoglycemia (Low Blood Sugar < 70 mg/dL): Symptoms include shakiness, sweating, dizziness, or confusion. Follow the 15-15 rule: consume 15g fast-acting carbohydrates (4 oz juice or 3-4 glucose tablets), recheck in 15 minutes. Seek urgent care if unresponsive.
DKA / Hyperglycemia Red Flags: Blood glucose > 300 mg/dL with nausea, vomiting, abdominal pain, fruity breath, or rapid breathing requires immediate Emergency Room evaluation.
Routine Care: Annual dilated retinal exam, urine albumin-to-creatinine ratio, lipid profile, and daily foot inspection. Book Endocrinology or General Physician consultation for medication titration.""",
    ),
    (
        "Fever, Influenza & Respiratory Triage SOP",
        "fever_respiratory_triage_sop.txt",
        """Fever & Acute Respiratory Infection Triage
Mild Viral Upper Respiratory Symptoms: Low-grade fever (< 101°F / 38.3°C), runny nose, mild sore throat, and body aches without breathing difficulty can be managed with oral hydration, rest, and paracetamol (acetaminophen) as weight/dose appropriate, followed by a General Physician tele-consultation or clinic visit if persisting beyond 48-72 hours.
Red Flags Requiring Urgent ER / 1122: Oxygen saturation (SpO2) < 92%, shortness of breath at rest, persistent chest pain, bluish lips, confusion, stiff neck, or fever > 103°F (39.4°C) unresponsive to antipyretics.
Dengue & Typhoid Caution (Regional Protocol): In persistent high fever > 3 days with retro-orbital pain, rash, or abdominal discomfort, avoid NSAIDs (ibuprofen/aspirin) due to bleeding risk until platelet count (CBC) is checked; consult Internal Medicine or General Physician.""",
    ),
    (
        "Dermatology Rashes, Eczema & Allergic Reactions",
        "dermatology_allergy_protocol.txt",
        """Dermatology & Allergic Skin Conditions Guide
Common Outpatient Presentations: Atopic dermatitis (eczema), contact dermatitis, fungal tinea infections, urticaria (hives), and acne vulgaris. Recommend fragrance-free moisturizers, lukewarm showers, and avoiding known triggers. Avoid applying unprescribed potent topical steroids to facial or fungal rashes.
Anaphylaxis Emergency Warning: If skin hives or swelling are accompanied by lip/tongue swelling, hoarse voice, throat tightness, wheezing, or dizziness, this is anaphylaxis — administer epinephrine if prescribed and call Rescue 1122 immediately.
Specialist Referral: Persistent, spreading, blistering, or painful skin lesions should be evaluated by a verified Dermatologist.""",
    ),
    (
        "Pediatrics Fever, Hydration & Vaccination Schedule",
        "pediatrics_care_vaccination.txt",
        """Pediatric Outpatient & Immunization Protocol
Infant Fever Alert: Any fever >= 100.4°F (38.0°C) in an infant under 3 months old requires immediate Emergency Room evaluation — do not wait for a routine OPD slot.
Oral Rehydration (ORS): For mild pediatric gastroenteritis/diarrhea, give frequent small sips of WHO-standard ORS. Warning signs of severe dehydration include sunken eyes, no tears, dry mouth, lethargy, or no wet diaper for > 6 hours.
EPI & Routine Vaccinations: BCG & OPV-0 at birth; Pentavalent + PCV + Rotavirus at 6, 10, and 14 weeks; Measles/MR at 9 and 15 months. Book a verified Pediatrician for growth tracking and immunization catch-up.""",
    ),
    (
        "Neurology Headache, Migraine & Stroke Red Flags",
        "neurology_headache_stroke_sop.txt",
        """Neurology Headache & Stroke Triage Protocol
Migraine vs Tension Headache: Tension headaches present as mild-to-moderate bilateral band-like pressure. Migraines are often unilateral, throbbing, and accompanied by nausea, photophobia, or visual aura. Keep a headache diary tracking sleep, hydration, and triggers before consulting a Neurologist.
Stroke FAST Emergency Protocol: Face drooping, Arm weakness, Speech difficulty, Time to call Rescue 1122 immediately. Sudden 'thunderclap' worst-ever headache, new seizure, or sudden vision loss also require immediate Emergency care (thrombolysis window is time-critical).""",
    ),
    (
        "Gastroenterology Acidity, Gastritis & Abdominal Care",
        "gastroenterology_abdominal_care.txt",
        """Gastroenterology Outpatient Guidance
GERD & Gastritis: Heartburn, acid reflux, and mild epigastric discomfort improve with smaller meals, avoiding spicy/fried foods, not lying down within 2-3 hours of eating, and elevating the head of the bed.
Urgent Red Flags: Black tarry stools (melena), vomiting blood, severe right-lower-quadrant abdominal pain with fever (possible appendicitis), persistent jaundice, or inability to keep fluids down for 24 hours require urgent hospital evaluation.
Book a Gastroenterologist or General Physician for persistent dyspepsia > 2 weeks or H. pylori testing.""",
    ),
    (
        "Orthopedics Back Pain, Sprains & Joint Care",
        "orthopedics_joint_care.txt",
        """Orthopedics & Musculoskeletal Triage
Acute Soft-Tissue Strain/Sprain: Apply RICE (Rest, Ice 15-20 min, Compression, Elevation) during the first 48 hours for mild ankle or knee sprains without deformity.
Red Flags Requiring Urgent Imaging/ER: Inability to bear weight, visible joint deformity, numbness/tingling in legs, saddle anesthesia, or loss of bowel/bladder control with back pain (cauda equina emergency).
Chronic knee osteoarthritis or persistent lower back pain > 4 weeks should be booked with an Orthopedic Specialist.""",
    ),
    (
        "Laboratory Test Preparation & Preventive Screening",
        "lab_prep_preventive_screening.txt",
        """Diagnostic Lab Preparation & Annual Screening Guide
Fasting Requirements: Lipid profile and fasting blood glucose require 8 to 12 hours of overnight fasting (plain water is permitted; avoid tea, coffee, and juice). HbA1c, CBC, Thyroid (TSH), and Liver/Kidney function tests generally do not require fasting.
Medication Timing: Unless instructed otherwise by your doctor, take regular blood pressure medications with a sip of water on the morning of blood draw.
Preventive Screening: Adults >= 35 years should check annual BP, fasting glucose/HbA1c, and lipid panel. Cardiac risk assessment (XGBoost + SHAP in Doctor CDSS) integrates age, BP, cholesterol, fasting sugar, and ECG findings.""",
    ),
    (
        "MediAssist AI Booking, Telemedicine & Clinic Policies",
        "mediassist_booking_telemedicine_policy.txt",
        """MediAssist AI Platform & Hospital Network Policies
Appointment Booking: Patients can book verified Hospital OPD or Personal Private Clinic slots by city (Islamabad, Lahore, Karachi, Rawalpindi) and specialty. All bookings use real-time transactional slot locking to prevent double-booking.
Cancellations & Rescheduling: Appointments may be cancelled or rescheduled directly from 'My Appointments' at least 2 hours prior to the scheduled time.
Telemedicine & AI Safety: MediAssist AI provides educational guidance grounded in hospital SOPs and helps locate specialists, but never diagnoses or prescribes autonomously. Every prescription and clinical decision is verified by a PMDC-licensed physician.""",
    ),
    (
        "Endocrinology & Thyroid Disorder Protocol",
        "endocrinology_thyroid_protocol.txt",
        """Endocrinology & Thyroid Care Guideline
Hypothyroidism vs Hyperthyroidism: Unexplained weight gain, fatigue, cold intolerance, and dry skin may suggest hypothyroidism (elevated TSH). Weight loss, palpitations, heat intolerance, and tremors may suggest hyperthyroidism (suppressed TSH).
Follow-up: Always check serum TSH and Free T4 before adjusting levothyroxine or antithyroid medication. Take levothyroxine on an empty stomach 30-60 minutes before breakfast. Book an Endocrinologist for hormone panel interpretation.""",
    ),
    (
        "ENT Ear, Nose, Throat & Sinusitis SOP",
        "ent_sinus_throat_sop.txt",
        """ENT Outpatient & Acute Sinus/Throat Protocol
Viral vs Bacterial Sore Throat: Mild sore throat with cough and runny nose is usually viral and improves with warm saline gargles, hydration, and paracetamol. High fever, swollen tonsils with white exudates, and tender neck nodes without cough warrant ENT or GP evaluation for strep pharyngitis.
Sinusitis & Ear Care: Steam inhalation and saline nasal sprays relieve mild sinus congestion. Avoid inserting cotton swabs into the ear canal. Urgent red flags: severe ear pain with high fever, facial swelling, or sudden hearing loss.""",
    ),
    (
        "Ophthalmology Eye Care & Vision Red Flags",
        "ophthalmology_eye_care.txt",
        """Ophthalmology & Urgent Eye Triage
Conjunctivitis & Dry Eyes: Mild eye redness or gritty irritation improves with preservative-free artificial tears and strict hand hygiene; avoid rubbing eyes or sharing towels. Never apply steroid eye drops without an Ophthalmologist's exam.
Emergency Eye Red Flags: Sudden vision loss, severe eye pain with headache/halos (acute angle-closure glaucoma), chemical splash, or penetrating eye injury require immediate Emergency Room / Ophthalmologist care.""",
    ),
    (
        "Psychiatry Anxiety, Stress & Sleep Hygiene",
        "psychiatry_sleep_anxiety.txt",
        """Mental Health, Anxiety & Sleep Hygiene Protocol
Sleep Hygiene: Keep a consistent sleep/wake schedule, avoid screens and caffeine 4-6 hours before bed, and practice slow diaphragmatic breathing (4-7-8 technique) for acute stress or panic episodes.
Specialist Care: Persistent low mood, panic attacks, or insomnia lasting >2 weeks benefit from a confidential Psychiatrist consultation. Crisis Alert: Any thoughts of self-harm require immediate family support and emergency 1122 / hospital intervention.""",
    ),
    (
        "Urology Kidney Stones & UTI Management",
        "urology_kidney_uti.txt",
        """Urology & Urinary Tract Care Guideline
Urinary Tract Infection (UTI): Burning urination, urinary frequency, and suprapubic discomfort require urine routine/culture testing before starting targeted antibiotics. Increase plain water intake (2-2.5L/day unless fluid-restricted).
Kidney Stone & Emergency Red Flags: Severe flank pain radiating to the groin with blood in urine (hematuria), persistent vomiting, or high fever with chills (obstructive pyelonephritis) requires urgent Urologist or ER evaluation.""",
    ),
    (
        "Gynecology & Women's Preventive Care",
        "gynecology_womens_health.txt",
        """Gynecology & Antenatal Outpatient Guide
Routine & Antenatal Care: Early prenatal registration, folic acid supplementation (400 mcg/day), iron/hemoglobin monitoring, blood pressure checks, and scheduled ultrasound screening support healthy pregnancy outcomes.
Urgent Obstetric/Gynecologic Red Flags: Severe pelvic pain, heavy vaginal bleeding, severe headache with blurred vision or high BP during pregnancy (pre-eclampsia warning), or reduced fetal movements require immediate emergency evaluation.""",
    ),
]


async def main() -> None:
    kb_dir = Path("data/knowledge_base")
    kb_dir.mkdir(parents=True, exist_ok=True)
    hospital_id = uuid.UUID(settings.DEFAULT_HOSPITAL_ID)

    async with async_session_maker() as db:
        admin_user = (
            await db.execute(select(User).where(User.role == UserRole.ADMIN).order_by(User.created_at.asc()))
        ).scalars().first()
        admin_id = admin_user.id if admin_user else None

        existing_titles = set(
            (
                await db.execute(
                    select(UploadedDocument.title).where(
                        UploadedDocument.hospital_id == hospital_id,
                        UploadedDocument.deleted_at.is_(None),
                    )
                )
            )
            .scalars()
            .all()
        )

        added_docs = 0
        added_chunks = 0

        for title, fname, content in KB_DOCS:
            if title in existing_titles:
                continue

            fpath = kb_dir / fname
            fpath.write_text(content.strip(), encoding="utf-8")

            chunks = chunk_text(content.strip(), chunk_size=500, overlap=80)
            chunk_count = index_document_chunks(str(hospital_id), title, chunks)

            doc = UploadedDocument(
                hospital_id=hospital_id,
                uploaded_by_user_id=admin_id,
                title=title,
                file_name=fname,
                file_path=str(fpath),
                mime_type="text/plain",
                file_size_bytes=len(content.encode("utf-8")),
                category=DocumentCategory.KNOWLEDGE_BASE,
                ingestion_status=IngestionStatus.INDEXED,
                faiss_index_name=f"{hospital_id}.index",
                chunk_count=chunk_count,
            )
            db.add(doc)
            added_docs += 1
            added_chunks += chunk_count

        await db.commit()
        print(f"Seeded {added_docs} new KB documents ({added_chunks} new FAISS chunks).")


if __name__ == "__main__":
    asyncio.run(main())
