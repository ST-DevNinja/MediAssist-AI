"""Doctor catalog and intelligent location-aware matching engine for MediAssist AI.

Matches patients with the best verified doctor based on:
1. Patient's city (detected from query or user profile).
2. Clinical condition/symptoms or specialty requested.
3. Doctor credentials, rating, and hospital or private clinic affiliation.
"""

from typing import Any

VERIFIED_DOCTORS: list[dict[str, Any]] = [
    # Islamabad & Rawalpindi
    {
        "id": "doc-1",
        "name": "Dr. Ali Khan",
        "specialty": "Cardiologist",
        "department": "Cardiology",
        "hospital_name": "Shifa International Hospital",
        "city": "Islamabad",
        "practice_type": "Hospital",
        "qualification": "MBBS, FCPS (Cardiology), FACC",
        "fee_pkr": 2500,
        "rating": 4.9,
        "experience_yrs": 14,
        "available_today": True,
    },
    {
        "id": "doc-2",
        "name": "Dr. Sara Fatima",
        "specialty": "Pulmonologist",
        "department": "Pulmonology",
        "hospital_name": "Ali Medical Centre & Private Clinic",
        "city": "Islamabad",
        "practice_type": "Personal Private Clinic",
        "qualification": "MBBS, MRCP (UK), FCPS",
        "fee_pkr": 2200,
        "rating": 4.8,
        "experience_yrs": 11,
        "available_today": True,
    },
    {
        "id": "doc-3",
        "name": "Dr. Usman Tariq",
        "specialty": "General Physician",
        "department": "General Medicine",
        "hospital_name": "PIMS Hospital & Tariq Family Clinic",
        "city": "Islamabad",
        "practice_type": "Personal Private Clinic",
        "qualification": "MBBS, MCPS, MD (Internal Med)",
        "fee_pkr": 1800,
        "rating": 4.7,
        "experience_yrs": 16,
        "available_today": True,
    },
    {
        "id": "doc-4",
        "name": "Dr. Ayesha Noor",
        "specialty": "Pediatrician",
        "department": "Pediatrics",
        "hospital_name": "Maroof International Hospital",
        "city": "Islamabad",
        "practice_type": "Hospital",
        "qualification": "MBBS, DCH, FCPS (Pediatrics)",
        "fee_pkr": 2000,
        "rating": 4.9,
        "experience_yrs": 12,
        "available_today": True,
    },
    {
        "id": "doc-5",
        "name": "Dr. Kamran Bashir",
        "specialty": "Cardiologist",
        "department": "Cardiology",
        "hospital_name": "Rawalpindi Institute of Cardiology (RIC)",
        "city": "Rawalpindi",
        "practice_type": "Hospital",
        "qualification": "MBBS, FCPS, MS Cardiology",
        "fee_pkr": 2400,
        "rating": 4.9,
        "experience_yrs": 15,
        "available_today": True,
    },
    {
        "id": "doc-6",
        "name": "Dr. Tariq Mehmood",
        "specialty": "Orthopedic Surgeon",
        "department": "Orthopedics",
        "hospital_name": "Holy Family Hospital & Private Practice",
        "city": "Rawalpindi",
        "practice_type": "Personal Private Clinic",
        "qualification": "MBBS, MS (Ortho), Fellowship Arthroscopy",
        "fee_pkr": 2500,
        "rating": 4.8,
        "experience_yrs": 18,
        "available_today": True,
    },
    # Lahore
    {
        "id": "doc-7",
        "name": "Dr. Bilal Asif",
        "specialty": "Cardiologist",
        "department": "Cardiology",
        "hospital_name": "Punjab Institute of Cardiology (PIC)",
        "city": "Lahore",
        "practice_type": "Hospital",
        "qualification": "MBBS, FCPS (Cardiology), FSCAI",
        "fee_pkr": 3000,
        "rating": 5.0,
        "experience_yrs": 17,
        "available_today": True,
    },
    {
        "id": "doc-8",
        "name": "Dr. Zainab Tariq",
        "specialty": "Dermatologist",
        "department": "Dermatology",
        "hospital_name": "Tariq Skin & Laser Aesthetic Clinic",
        "city": "Lahore",
        "practice_type": "Personal Private Clinic",
        "qualification": "MBBS, MCPS (Dermatology), Board Certified",
        "fee_pkr": 2500,
        "rating": 4.9,
        "experience_yrs": 10,
        "available_today": True,
    },
    {
        "id": "doc-9",
        "name": "Dr. Farhan Saeed",
        "specialty": "Neurologist",
        "department": "Neurology",
        "hospital_name": "Doctors Hospital & Medical Center",
        "city": "Lahore",
        "practice_type": "Hospital",
        "qualification": "MBBS, MD (Neurology), FCPS",
        "fee_pkr": 2800,
        "rating": 4.8,
        "experience_yrs": 14,
        "available_today": True,
    },
    {
        "id": "doc-10",
        "name": "Dr. Hina Tahir",
        "specialty": "Pediatrician",
        "department": "Pediatrics",
        "hospital_name": "Children's Hospital Lahore & Tahir Clinic",
        "city": "Lahore",
        "practice_type": "Personal Private Clinic",
        "qualification": "MBBS, FCPS (Pediatrics)",
        "fee_pkr": 2000,
        "rating": 4.9,
        "experience_yrs": 13,
        "available_today": True,
    },
    # Karachi
    {
        "id": "doc-11",
        "name": "Dr. Noman Qureshi",
        "specialty": "Cardiologist",
        "department": "Cardiology",
        "hospital_name": "Tabba Heart Institute & Qureshi Clinic",
        "city": "Karachi",
        "practice_type": "Personal Private Clinic",
        "qualification": "MBBS, FCPS, Fellow Interventional Cardiology",
        "fee_pkr": 3200,
        "rating": 5.0,
        "experience_yrs": 19,
        "available_today": True,
    },
    {
        "id": "doc-12",
        "name": "Dr. Maryam Siddiqui",
        "specialty": "Gynecologist",
        "department": "Gynecology & Obstetrics",
        "hospital_name": "South City Hospital",
        "city": "Karachi",
        "practice_type": "Hospital",
        "qualification": "MBBS, MRCOG (UK), FCPS",
        "fee_pkr": 2800,
        "rating": 4.9,
        "experience_yrs": 15,
        "available_today": True,
    },
    {
        "id": "doc-13",
        "name": "Dr. Asadullah Memon",
        "specialty": "Gastroenterologist",
        "department": "Gastroenterology",
        "hospital_name": "Aga Khan University Hospital (AKUH)",
        "city": "Karachi",
        "practice_type": "Hospital",
        "qualification": "MBBS, FCPS, Fellowship Advanced Endoscopy",
        "fee_pkr": 3500,
        "rating": 4.9,
        "experience_yrs": 16,
        "available_today": True,
    },
    {
        "id": "doc-14",
        "name": "Dr. Sadia Rehman",
        "specialty": "Dermatologist",
        "department": "Dermatology",
        "hospital_name": "Liaquat National Hospital & Rehman Derma Clinic",
        "city": "Karachi",
        "practice_type": "Personal Private Clinic",
        "qualification": "MBBS, MCPS (Derma), Aesthetic Fellow",
        "fee_pkr": 2400,
        "rating": 4.8,
        "experience_yrs": 9,
        "available_today": True,
    },
    # Peshawar
    {
        "id": "doc-15",
        "name": "Dr. Zulfiqar Durrani",
        "specialty": "Cardiologist",
        "department": "Cardiology",
        "hospital_name": "Northwest General Hospital & Durrani Clinic",
        "city": "Peshawar",
        "practice_type": "Personal Private Clinic",
        "qualification": "MBBS, FCPS (Cardiology)",
        "fee_pkr": 2500,
        "rating": 4.8,
        "experience_yrs": 14,
        "available_today": True,
    },
    {
        "id": "doc-16",
        "name": "Dr. Gulrukh Afridi",
        "specialty": "Gynecologist",
        "department": "Gynecology & Obstetrics",
        "hospital_name": "Lady Reading Hospital (LRH)",
        "city": "Peshawar",
        "practice_type": "Hospital",
        "qualification": "MBBS, FCPS (Obs & Gynae)",
        "fee_pkr": 2200,
        "rating": 4.7,
        "experience_yrs": 12,
        "available_today": True,
    },
    {
        "id": "doc-17",
        "name": "Dr. Shahab Khattak",
        "specialty": "Pediatrician",
        "department": "Pediatrics",
        "hospital_name": "Khyber Teaching Hospital (KTH)",
        "city": "Peshawar",
        "practice_type": "Hospital",
        "qualification": "MBBS, MCPS, FCPS (Pediatrics)",
        "fee_pkr": 2000,
        "rating": 4.8,
        "experience_yrs": 11,
        "available_today": True,
    },
    # Multan
    {
        "id": "doc-18",
        "name": "Dr. Javed Iqbal",
        "specialty": "General Physician",
        "department": "General Medicine",
        "hospital_name": "Nishtar Hospital & Iqbal Family Clinic",
        "city": "Multan",
        "practice_type": "Personal Private Clinic",
        "qualification": "MBBS, FCPS (Internal Med)",
        "fee_pkr": 1800,
        "rating": 4.8,
        "experience_yrs": 20,
        "available_today": True,
    },
    # Faisalabad
    {
        "id": "doc-19",
        "name": "Dr. Rizwan Haider",
        "specialty": "Cardiologist",
        "department": "Cardiology",
        "hospital_name": "Allied Hospital & Haider Cardiac Clinic",
        "city": "Faisalabad",
        "practice_type": "Personal Private Clinic",
        "qualification": "MBBS, FCPS (Cardio)",
        "fee_pkr": 2200,
        "rating": 4.8,
        "experience_yrs": 15,
        "available_today": True,
    },
    # Quetta
    {
        "id": "doc-20",
        "name": "Dr. Nasir Mengal",
        "specialty": "Orthopedic Surgeon",
        "department": "Orthopedics",
        "hospital_name": "Bolan Medical Complex & Mengal Ortho Clinic",
        "city": "Quetta",
        "practice_type": "Personal Private Clinic",
        "qualification": "MBBS, MS Orthopedics",
        "fee_pkr": 2000,
        "rating": 4.7,
        "experience_yrs": 13,
        "available_today": True,
    },
]

KNOWN_CITIES = [
    "Islamabad",
    "Rawalpindi",
    "Lahore",
    "Karachi",
    "Peshawar",
    "Multan",
    "Faisalabad",
    "Quetta",
]


def detect_city_from_text(text: str) -> str | None:
    """Scan query text for known Pakistani cities."""
    lower = text.lower()
    for city in KNOWN_CITIES:
        if city.lower() in lower:
            return city
    return None


def detect_specialty_from_text(text: str) -> str:
    """Map reported symptoms or keywords to clinical department."""
    lower = text.lower()

    if any(k in lower for k in ["chest pain", "heart", "cardio", "bp", "blood pressure", "hypertension", "palpitation", "angina"]):
        return "Cardiology"
    if any(k in lower for k in ["breath", "breathing", "cough", "asthma", "lung", "pulmonary", "wheez"]):
        return "Pulmonology"
    if any(k in lower for k in ["skin", "rash", "acne", "itching", "eczema", "derma", "hair", "hives"]):
        return "Dermatology"
    if any(k in lower for k in ["child", "baby", "pediatric", "infant", "kid", "fever in kid"]):
        return "Pediatrics"
    if any(k in lower for k in ["bone", "joint", "fracture", "knee", "spine", "back pain", "leg", "ankle", "foot", "hand", "wrist", "arm", "elbow", "neck", "shoulder", "sprain", "muscle", "ortho", "arthritis"]):
        return "Orthopedics"
    if any(k in lower for k in ["headache", "migraine", "brain", "neuro", "dizziness", "seizure", "numb"]):
        return "Neurology"
    if any(k in lower for k in ["stomach", "acidity", "gastric", "ulcer", "vomit", "diarrhea", "liver", "abdomen", "indigestion", "gut"]):
        return "Gastroenterology"
    if any(k in lower for k in ["women", "pregnancy", "period", "gynae", "obstetric", "menstrual"]):
        return "Gynecology & Obstetrics"
    if any(k in lower for k in ["diabetes", "sugar", "thyroid", "insulin", "hormone", "endocrin"]):
        return "Endocrinology"
    if any(k in lower for k in ["ear", "nose", "throat", "sinus", "tonsil", "hearing", "ent"]):
        return "ENT"
    if any(k in lower for k in ["eye", "vision", "blurry", "glasses", "cataract", "ophthalm"]):
        return "Ophthalmology"
    if any(k in lower for k in ["anxiety", "depression", "stress", "sleep", "insomnia", "panic", "mental", "psych"]):
        return "Psychiatry"
    if any(k in lower for k in ["kidney", "urine", "urinary", "bladder", "stone", "urol"]):
        return "Urology"

    return "General Medicine"


def find_best_doctor_for_query(message: str, patient_city: str | None = None) -> tuple[dict[str, Any] | None, str, str]:
    """Find the best verified doctor matching the patient's location and clinical symptoms.

    Returns: (matched_doctor_dict, resolved_city, matched_specialty)
    """
    resolved_city = detect_city_from_text(message) or (patient_city.strip() if patient_city else "Islamabad")
    specialty = detect_specialty_from_text(message)

    # 1. Filter by city and department
    city_doctors = [d for d in VERIFIED_DOCTORS if d["city"].lower() == resolved_city.lower()]

    matched = [d for d in city_doctors if d["department"].lower() == specialty.lower()]

    if matched:
        # Sort by rating desc
        matched.sort(key=lambda d: d.get("rating", 0.0), reverse=True)
        return matched[0], resolved_city, specialty

    # 2. If no exact specialty in this city, find General Medicine in this city
    gen_med = [d for d in city_doctors if "general" in d["department"].lower()]
    if gen_med:
        gen_med.sort(key=lambda d: d.get("rating", 0.0), reverse=True)
        return gen_med[0], resolved_city, specialty

    # 3. If any doctor in this city, pick top rated
    if city_doctors:
        city_doctors.sort(key=lambda d: d.get("rating", 0.0), reverse=True)
        return city_doctors[0], resolved_city, specialty

    # 4. Fallback to national top doctor in this specialty
    national_matched = [d for d in VERIFIED_DOCTORS if d["department"].lower() == specialty.lower()]
    if national_matched:
        national_matched.sort(key=lambda d: d.get("rating", 0.0), reverse=True)
        return national_matched[0], national_matched[0]["city"], specialty

    return VERIFIED_DOCTORS[0], "Islamabad", specialty
