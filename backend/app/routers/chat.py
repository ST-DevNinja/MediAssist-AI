import datetime
import uuid
from typing import Any

import httpx
from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.doctor_catalog import (
    detect_city_from_text,
    detect_specialty_from_text,
    find_best_doctor_for_query,
)
from app.core.logging import logger
from app.models import (
    Appointment,
    AppointmentStatus,
    AuditLog,
    Doctor,
    DoctorLeave,
    DoctorSchedule,
    DoctorVerificationStatus,
    FlaggedConversation,
    Hospital,
    TriageSeverity,
    TriageStatus,
    User,
)
from app.services.rag_service import search_hospital_kb

router = APIRouter(prefix="/chat", tags=["AI Clinical Chatbot"])


class ChatHistoryMessage(BaseModel):
    sender: str  # "user" | "assistant"
    text: str


class ChatRequest(BaseModel):
    user_id: str = Field(..., description="Unique user or patient ID to maintain isolated memory")
    user_name: str = Field(..., description="Full name of patient or doctor")
    user_role: str = Field("patient", description="Role: 'patient' or 'doctor'")
    hospital_id: str | None = Field(None, description="Tenant hospital UUID for FAISS RAG lookup")
    patient_city: str | None = Field(None, description="Patient city/location in Pakistan")
    hospital_name: str | None = Field(None, description="Doctor clinic or affiliated hospital name")
    doctor_specialty: str | None = Field(None, description="Logged-in doctor's medical specialty")
    message: str = Field(..., description="Latest query message from user")
    history: list[ChatHistoryMessage] = Field(default_factory=list, description="Prior conversation memory history")
    voice_mode: bool = Field(False, description="When true, generate ultra-concise spoken replies for Jarvis Voice")


class ChatResponse(BaseModel):
    reply: str
    is_emergency: bool = False
    recommended_doctor: dict[str, Any] | None = None
    sources: list[dict[str, Any]] = Field(default_factory=list)
    suggested_actions: list[str] = Field(default_factory=list)
    timestamp: str


def _detect_emergency(text: str) -> bool:
    lower = text.lower()
    emergency_keywords = [
        "chest pain",
        "radiating to jaw",
        "radiating to left arm",
        "heart attack",
        "cannot breathe",
        "can't breathe",
        "severe breathlessness",
        "unconscious",
        "stroke",
        "slurred speech",
        "severe bleeding",
        "suicide",
    ]
    return any(keyword in lower for keyword in emergency_keywords)


async def _call_gemini_api(api_key: str, system_prompt: str, user_message: str, history: list[ChatHistoryMessage]) -> str | None:
    try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={api_key}"
        contents = []

        # Convert prior history into Gemini format
        for item in history[-4:]:  # Keep crisp recent context
            role = "user" if item.sender == "user" else "model"
            contents.append({"role": role, "parts": [{"text": item.text}]})

        contents.append({"role": "user", "parts": [{"text": f"Instruction: {system_prompt}\n\nQuestion: {user_message}"}]})

        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, json={"contents": contents})
            if resp.status_code == 200:
                data = resp.json()
                candidate = data.get("candidates", [{}])[0]
                text = candidate.get("content", {}).get("parts", [{}])[0].get("text", "")
                if text.strip():
                    return text.strip()
    except Exception as e:
        logger.warning(f"Gemini API call failed, falling back to local clinical engine: {e}")
    return None


_groq_key_index = 0


async def _call_groq_api(
    api_keys: list[str],
    system_prompt: str,
    user_message: str,
    history: list[ChatHistoryMessage],
    voice_mode: bool = False,
) -> str | None:
    global _groq_key_index
    if not api_keys:
        return None

    url = "https://api.groq.com/openai/v1/chat/completions"
    messages = [{"role": "system", "content": system_prompt}]
    for item in history[-6:]:
        role = "user" if item.sender == "user" else "assistant"
        messages.append({"role": role, "content": item.text})
    messages.append({"role": "user", "content": user_message})

    # Use ultra-fast Qwen (0.12s) first for voice mode, and 20B low-reasoning (0.5s) for text
    model_candidates = (
        ["qwen/qwen3.8-27b", "openai/gpt-oss-20b", settings.GROQ_MODEL]
        if voice_mode
        else ["openai/gpt-oss-20b", "qwen/qwen3.8-27b", settings.GROQ_MODEL]
    )
    payload_extra: dict[str, Any] = {
        "max_tokens": 300 if voice_mode else 450,
    }

    total_keys = len(api_keys)
    start_idx = _groq_key_index % total_keys

    async with httpx.AsyncClient(timeout=18.0) as client:
        for offset in range(total_keys):
            key_idx = (start_idx + offset) % total_keys
            api_key = api_keys[key_idx]
            headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}

            for model_name in model_candidates:
                try:
                    model_payload = dict(payload_extra)
                    if "gpt-oss" in model_name:
                        model_payload["reasoning_effort"] = "low"
                    resp = await client.post(
                        url,
                        headers=headers,
                        json={
                            "model": model_name,
                            "messages": messages,
                            "temperature": 0.4,
                            **model_payload,
                        },
                    )
                    if resp.status_code == 200:
                        data = resp.json()
                        text = (data["choices"][0]["message"].get("content") or "").strip()
                        text = text.replace("\u202f", " ").replace("\u00a0", " ")
                        text = text.replace("### ", "").replace("###", "").replace("---", "").strip()
                        text = text.replace("ChatGPT", "Jarvis from MediAssist AI").replace("OpenAI", "MediAssist AI")
                        if text:
                            _groq_key_index = key_idx
                            return text
                    else:
                        logger.warning(
                            f"Groq key #{key_idx + 1} ({model_name}) returned {resp.status_code}; rotating..."
                        )
                        if resp.status_code in (401, 403, 429):
                            break  # Immediately rotate to next API key on auth/rate/token limit
                except Exception as e:
                    logger.warning(f"Groq key #{key_idx + 1} error: {e}; rotating...")
                    break

        # Advance pointer so next request wraps around cleanly
        _groq_key_index = (start_idx + 1) % total_keys
    return None


async def _call_openai_api(api_key: str, system_prompt: str, user_message: str, history: list[ChatHistoryMessage]) -> str | None:
    try:
        url = "https://api.openai.com/v1/chat/completions"
        messages = [{"role": "system", "content": system_prompt}]
        for item in history[-4:]:
            role = "user" if item.sender == "user" else "assistant"
            messages.append({"role": role, "content": item.text})
        messages.append({"role": "user", "content": user_message})

        headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, headers=headers, json={"model": "gpt-4o-mini", "messages": messages})
            if resp.status_code == 200:
                data = resp.json()
                return data["choices"][0]["message"]["content"].strip()
    except Exception as e:
        logger.warning(f"OpenAI API call failed, falling back to local clinical engine: {e}")
    return None


def _intelligent_clinical_fallback(
    message: str,
    user_name: str,
    user_role: str,
    hospital_name: str | None,
    patient_city: str | None,
    recommended_doc: dict[str, Any] | None,
    history: list[ChatHistoryMessage],
    rag_hits: list[dict[str, Any]] | None = None,
) -> str:
    """Delivers warm, empathetic, FAISS-grounded clinical responses."""
    lower = message.lower().strip()
    first_name = (user_name or "there").split()[0]
    top_rag = rag_hits[0] if rag_hits else None

    # 0. Warm greetings & conversational openers
    if lower in {"hi", "hello", "hey", "salam", "assalam o alaikum", "aoa", "good morning", "good evening"} or (
        len(lower.split()) <= 3 and any(g in lower for g in ["hi", "hello", "salam", "hey", "thanks", "thank you"])
    ):
        if "thank" in lower:
            return (
                f"You're very welcome, {first_name}! Take good care of yourself, and let me know anytime "
                "if you have new symptoms, lab questions, or want to book a consultation."
            )
        if user_role == "doctor":
            return (
                f"Hello Dr. {first_name}! I'm your CDSS & FAISS clinical assistant at {hospital_name or 'your clinic'}. "
                "Ask me about differential workups, drug interactions, or hospital SOP protocols anytime."
            )
        return (
            f"Hello {first_name}! I'm MediAssist AI, your clinical companion. "
            "How are you feeling today? Tell me any symptoms, medication questions, or lab prep doubts, "
            "and I can also help you book a verified specialist in your city."
        )

    # 0b. Identity / Platform / Project questions (never recommend a doctor for meta questions)
    if any(
        k in lower
        for k in [
            "what is this project",
            "this website",
            "this platform",
            "what are you",
            "who are you",
            "about mediassist",
            "what can you do",
            "tell me about yourself",
        ]
    ):
        return (
            "I am Jarvis from MediAssist AI — your clinical intelligence assistant built on FastAPI, React, PostgreSQL 16, and FAISS RAG. "
            "I can triage symptoms, explain hospital protocols, recommend any of our 14 verified specialists in Islamabad and Rawalpindi, and book appointments directly."
        )

    # 1. Pharmacological & Drug Interaction queries
    if any(k in lower for k in ["panadol", "risek", "lipiget", "aspirin", "augmentin", "medicine", "dosage", "drug", "interaction"]):
        if "panadol" in lower and "risek" in lower:
            return (
                f"Good question, {first_name}. Panadol (Paracetamol) and Risek (Omeprazole 20mg) have no adverse interactions and are generally safe to take together — "
                "Omeprazole protects your stomach lining while Paracetamol relieves pain or fever (stay under 4,000mg/day for adults). "
                "If your symptoms last more than 2–3 days, let me know so we can connect you with a General Physician."
            )
        if "aspirin" in lower and "lipiget" in lower:
            return (
                f"Yes, {first_name} — Aspirin (75–100mg) and Lipiget (Atorvastatin 10–20mg) are commonly prescribed together with no negative interaction. "
                "Just be sure to take Aspirin with or right after a meal to avoid stomach irritation, and never stop either without checking with your Cardiologist."
            )
        return (
            f"Always take medications according to your doctor's prescribed timing and dosage, {first_name}. "
            "If you tell me the exact medicine names you're taking, I can check for common interactions or connect you with a physician."
        )

    # 2. Doctor Role specialized CDSS reasoning (with FAISS KB grounding)
    if user_role == "doctor":
        hosp_display = hospital_name or "Clinical Practice"
        kb_note = f" Per {top_rag['doc']}: {top_rag['text'][:240].strip()}..." if top_rag else ""
        if any(k in lower for k in ["chest", "heart", "bp", "hypertension", "angina", "palpitation"]):
            return (
                f"CDSS Cardiology ({hosp_display}): Consider a 12-lead ECG, hs-Troponin I/T, lipid panel, and renal function (eGFR/Creatinine) "
                f"to stratify acute coronary risk before adjusting antihypertensive or statin therapy.{kb_note}"
            )
        if any(k in lower for k in ["cough", "breath", "asthma", "lung", "wheez"]):
            return (
                f"CDSS Pulmonology ({hosp_display}): Check SpO2, peak expiratory flow/spirometry, and a PA Chest X-Ray "
                f"to rule out acute exacerbation or pneumonia before stepping up bronchodilator therapy.{kb_note}"
            )
        if top_rag:
            return f"CDSS Clinical Reference ({top_rag['doc']}): {top_rag['text']}"
        return (
            f"CDSS differential for Dr. {first_name} ({hosp_display}): "
            "Correlate current vitals with baseline labs (CBC, CMP, eGFR) and review active medications for adherence or interactions."
        )

    # 3. Direct doctor consultation & booking inquiries
    if any(k in lower for k in ["book", "appointment", "consultant", "schedule", "dr."]):
        if recommended_doc:
            return (
                f"I'd be happy to help you book, {first_name}! Based on what you're looking for in {recommended_doc['city']}, "
                f"**{recommended_doc['name']}** ({recommended_doc['specialty']} at {recommended_doc['hospital_name']}, Fee: Rs. {recommended_doc['fee_pkr']:,}) "
                "has open consultation slots ready below. Just tap a time slot to confirm your booking."
            )
        return f"Sure, {first_name}! You can browse verified specialists and open slots in the **Doctors Directory** tab."

    # 4. Symptom-aware empathetic guidance + FAISS KB grounding + specialist match
    doc_snippet = (
        f" If you'd like a medical checkup in {recommended_doc['city']}, **{recommended_doc['name']}** "
        f"({recommended_doc['specialty']}, Fee: Rs. {recommended_doc['fee_pkr']:,}) has open slots available below."
        if recommended_doc
        else ""
    )

    if any(k in lower for k in ["heart", "palpitation", "bp", "blood pressure", "hypertension", "angina"]):
        return (
            f"I understand how concerning heart or blood pressure symptoms can feel, {first_name}. "
            "Try to sit calmly, check your blood pressure if you have a cuff (normal is below 120/80 mmHg), and avoid caffeine or heavy exertion. "
            "Are you noticing dizziness, shortness of breath, or readings above 180/120 mmHg?" + doc_snippet
        )

    if any(k in lower for k in ["fever", "flu", "cold", "cough", "breath", "asthma", "wheez", "throat"]):
        return (
            f"I'm sorry you're feeling unwell, {first_name}. Stay well hydrated with water or warm fluids, get plenty of rest, and monitor your temperature — "
            "if fever persists beyond 3 days, avoid NSAIDs like ibuprofen until a doctor checks your CBC/platelets. "
            "How high is your fever, and are you having any trouble breathing?" + doc_snippet
        )

    if any(k in lower for k in ["headache", "migraine", "dizzy", "dizziness", "vertigo"]):
        return (
            f"Headaches can be really draining, {first_name}. Resting in a quiet, dim room and staying hydrated can help ease tension or migraine symptoms. "
            "If this came on suddenly like the worst headache ever, or with blurred vision or weakness, please seek urgent ER care right away." + doc_snippet
        )

    if any(k in lower for k in ["skin", "rash", "acne", "itching", "eczema", "allergy", "hives"]):
        return (
            f"Skin irritation can be very uncomfortable, {first_name}. Keep the area clean and cool, avoid scratching, and skip unprescribed steroid creams until a doctor sees it. "
            "If you ever notice lip swelling or trouble breathing with hives, seek emergency care immediately." + doc_snippet
        )

    if any(k in lower for k in ["stomach", "acidity", "gastritis", "nausea", "vomit", "diarrhea", "abdomen", "belly"]):
        return (
            f"Stomach discomfort is tough to deal with, {first_name}. Sip small amounts of water or ORS, stick to bland light meals, and avoid spicy or oily food for now. "
            "How long has this been going on, and do you have any fever or severe pain?" + doc_snippet
        )

    # 5. FAISS Knowledge Base grounded answer for any other medical/policy query
    if top_rag:
        return (
            f"Here's what our clinical guidelines say, {first_name} (*{top_rag['doc']}*):\n\n"
            f"{top_rag['text']}"
            + (f"\n\n{doc_snippet.strip()}" if doc_snippet else "")
        )

    # 6. Warm general fallback
    if recommended_doc:
        return (
            f"I hear you, {first_name}. To make sure you get accurate, personalized care, I recommend checking in with "
            f"**{recommended_doc['name']}** ({recommended_doc['specialty']} at {recommended_doc['hospital_name']} in {recommended_doc['city']}, "
            f"Fee: Rs. {recommended_doc['fee_pkr']:,}). Could you share a bit more about how long you've felt this way?"
        )

    return (
        f"I'm here to help, {first_name}. Could you tell me a little more about your symptoms, how long they've lasted, "
        "or what kind of specialist you're looking for?"
    )


_SPECIALTY_STEMS = {
    "cardiology": "cardio",
    "pulmonology": "pulmo",
    "dermatology": "dermat",
    "pediatrics": "pediatr",
    "orthopedics": "orthoped",
    "neurology": "neuro",
    "gastroenterology": "gastro",
    "gynecology & obstetrics": "gynec",
    "endocrinology": "endocrin",
    "ent": "ent",
    "ophthalmology": "ophthalm",
    "psychiatry": "psych",
    "urology": "urol",
    "general medicine": "general",
}


async def _find_db_doctor_with_slots(
    db: AsyncSession,
    city: str,
    specialty: str,
) -> dict[str, Any] | None:
    """Find an approved PostgreSQL doctor matching specialty & city (with twin-city fallback)."""
    try:
        stem = _SPECIALTY_STEMS.get(specialty.lower(), specialty.lower()[:6])
        rows = (
            await db.execute(
                select(Doctor, User.full_name, Hospital.name)
                .join(User, Doctor.user_id == User.id)
                .join(Hospital, Doctor.hospital_id == Hospital.id)
                .where(
                    Doctor.verification_status == DoctorVerificationStatus.APPROVED,
                    Doctor.city.ilike(city),
                    User.is_active.is_(True),
                )
                .order_by(Doctor.rating.desc())
            )
        ).all()

        chosen = next(
            ((d, name, hosp) for d, name, hosp in rows if stem in d.specialty.lower()),
            None,
        )
        # If specialty isn't in this city and user is in Islamabad/Rawalpindi, check twin city
        if chosen is None and city.lower() in {"islamabad", "rawalpindi"}:
            twin_city = "Rawalpindi" if city.lower() == "islamabad" else "Islamabad"
            twin_rows = (
                await db.execute(
                    select(Doctor, User.full_name, Hospital.name)
                    .join(User, Doctor.user_id == User.id)
                    .join(Hospital, Doctor.hospital_id == Hospital.id)
                    .where(
                        Doctor.verification_status == DoctorVerificationStatus.APPROVED,
                        Doctor.city.ilike(twin_city),
                        User.is_active.is_(True),
                    )
                    .order_by(Doctor.rating.desc())
                )
            ).all()
            chosen = next(
                ((d, name, hosp) for d, name, hosp in twin_rows if stem in d.specialty.lower()),
                None,
            )

        if chosen is None:
            if not rows:
                return None
            chosen = rows[0]
        doc, full_name, hosp_name = chosen

        # Compute up to 3 upcoming open slots across the next 5 days
        now_utc = datetime.datetime.now(datetime.UTC)
        open_slots: list[str] = []
        for offset in range(1, 6):
            if len(open_slots) >= 3:
                break
            target_date = (now_utc + datetime.timedelta(days=offset)).date()
            on_leave = (
                await db.execute(
                    select(DoctorLeave.id).where(
                        DoctorLeave.doctor_id == doc.id,
                        DoctorLeave.leave_date == target_date,
                    )
                )
            ).scalar_one_or_none()
            if on_leave is not None:
                continue

            schedules = (
                await db.execute(
                    select(DoctorSchedule).where(
                        DoctorSchedule.doctor_id == doc.id,
                        DoctorSchedule.day_of_week == target_date.weekday(),
                        DoctorSchedule.is_active.is_(True),
                    )
                )
            ).scalars().all()
            if not schedules:
                continue

            day_start = datetime.datetime.combine(target_date, datetime.time.min, tzinfo=datetime.UTC)
            day_end = day_start + datetime.timedelta(days=1)
            booked_rows = (
                await db.execute(
                    select(Appointment.scheduled_at).where(
                        and_(
                            Appointment.doctor_id == doc.id,
                            Appointment.scheduled_at >= day_start,
                            Appointment.scheduled_at < day_end,
                            Appointment.status.in_(
                                [AppointmentStatus.SCHEDULED, AppointmentStatus.IN_PROGRESS]
                            ),
                        )
                    )
                )
            ).scalars().all()
            booked_set = {dt.astimezone(datetime.UTC).replace(second=0, microsecond=0) for dt in booked_rows}

            for sched in schedules:
                cursor = datetime.datetime.combine(target_date, sched.start_time, tzinfo=datetime.UTC)
                end_dt = datetime.datetime.combine(target_date, sched.end_time, tzinfo=datetime.UTC)
                step = datetime.timedelta(minutes=sched.slot_duration_minutes)
                while cursor + step <= end_dt and len(open_slots) < 3:
                    if cursor > now_utc and cursor not in booked_set:
                        open_slots.append(cursor.isoformat())
                    cursor += step

        return {
            "id": str(doc.id),
            "name": full_name,
            "specialty": doc.specialty,
            "department": doc.specialty,
            "hospital_name": hosp_name,
            "city": doc.city,
            "practice_type": doc.practice_type,
            "qualification": doc.qualification,
            "fee_pkr": doc.fee_pkr,
            "rating": doc.rating,
            "experience_yrs": doc.experience_yrs,
            "available_today": doc.available_today,
            "slots": open_slots,
        }
    except Exception as exc:
        logger.warning(f"DB doctor lookup fallback to catalog: {exc}")
        return None


@router.post("", response_model=ChatResponse, status_code=status.HTTP_200_OK)
async def handle_chat_message(
    request: ChatRequest,
    db: AsyncSession = Depends(get_db),
) -> ChatResponse:
    now_str = datetime.datetime.now().strftime("%I:%M %p")
    patient_city = request.patient_city or "Islamabad"
    hospital_id = request.hospital_id or settings.DEFAULT_HOSPITAL_ID

    is_public_visitor = request.user_role.strip().lower() in {"public", "visitor", "guest"}
    if is_public_visitor:
        public_prompt = (
            "IDENTITY RULE: Your name is Jarvis from MediAssist AI. NEVER say 'ChatGPT', 'OpenAI', or 'a language model'. "
            "If asked what you are, say: 'I am Jarvis from MediAssist AI.' "
            "You are the official voice guide for MediAssist AI (Air University Islamabad BS AI Final Year Project). "
            "Explain MediAssist AI clearly and enthusiastically to visitors, patients, doctors, or evaluation panelists in MAXIMUM 2 short, direct spoken sentences (no markdown). "
            "Key facts: MediAssist AI connects Patients, Doctors, and Hospital Admins on React 19, FastAPI, PostgreSQL 16, and isolated FAISS RAG (all-MiniLM-L6-v2). "
            "Patients register securely using 6-digit Gmail Email OTP verification, then get AI symptom triage, 14 verified specialists across Islamabad & Rawalpindi, and direct double-booking-protected slot booking (no OTP is needed for booking). "
            "Whenever someone asks about registering, signing up, or using you inside the portals, make sure to say: 'Yes, after your registration as a patient or doctor, you will unlock me full-time with the database history of yours.' "
            "Doctors get a Clinical Decision Support System (CDSS) with a trained UCI Heart Disease XGBoost model (920 patients, 0.9107 Test ROC-AUC) + TreeSHAP explainability. "
            "Admins verify PMDC doctor licenses and monitor Rescue 1122 emergency triage flags."
        )
        groq_keys = settings.get_groq_api_keys()
        public_reply: str | None = None
        if groq_keys:
            public_reply = await _call_groq_api(
                groq_keys,
                public_prompt,
                request.message,
                request.history,
                voice_mode=True,
            )
        if not public_reply:
            public_reply = (
                "MediAssist AI is an AI-powered healthcare platform built with FastAPI, React, PostgreSQL, and FAISS RAG. "
                "Patients can triage symptoms and book 14 specialists in Islamabad and Rawalpindi, while Doctors get an XGBoost Heart Risk Predictor with TreeSHAP explanations."
            )
        return ChatResponse(
            reply=public_reply,
            is_emergency=False,
            recommended_doctor=None,
            sources=[],
            suggested_actions=[],
            timestamp=now_str,
        )

    is_doctor = request.user_role.strip().lower() == "doctor"
    detected_city = detect_city_from_text(request.message) or patient_city
    detected_spec = detect_specialty_from_text(request.message)

    doctor_profile_ctx = ""
    is_meta_query = any(
        k in request.message.lower()
        for k in [
            "what is this project",
            "this website",
            "this platform",
            "what are you",
            "who are you",
            "about mediassist",
            "what can you do",
            "tell me about yourself",
        ]
    )

    if is_doctor or is_meta_query:
        recommended_doc = None
        resolved_city = detected_city
        matched_specialty = detected_spec
        doc_spec = request.doctor_specialty
        doc_qual = ""
        doc_pmdc = ""
        doc_hosp = request.hospital_name or "Clinical Practice"
        try:
            doc_stmt = select(Doctor, Hospital.name).join(Hospital, Doctor.hospital_id == Hospital.id).join(User, Doctor.user_id == User.id)
            try:
                uid = uuid.UUID(request.user_id)
                doc_row = (await db.execute(doc_stmt.where(User.id == uid))).first()
            except ValueError:
                doc_row = (await db.execute(doc_stmt.where(User.full_name == request.user_name))).first()
            if doc_row is not None:
                doc_obj, hosp_n = doc_row
                doc_spec = doc_obj.specialty or doc_spec
                doc_qual = doc_obj.qualification or ""
                doc_pmdc = doc_obj.pmdc_license or ""
                doc_hosp = hosp_n or doc_hosp
                resolved_city = doc_obj.city or resolved_city
        except Exception as exc:
            logger.warning(f"Doctor profile lookup skipped: {exc}")

        doctor_profile_ctx = (
            f"Physician: {request.user_name} | Specialty/Expertise: {doc_spec or 'General Medicine'}"
            f"{f' ({doc_qual})' if doc_qual else ''}"
            f"{f' | PMDC: {doc_pmdc}' if doc_pmdc else ''}"
            f" | Hospital/Clinic: {doc_hosp} | City: {resolved_city}."
        )
    else:
        # Prefer live PostgreSQL doctor + real open slots when available in that city
        db_doc = await _find_db_doctor_with_slots(db, detected_city, detected_spec)
        if db_doc is not None:
            recommended_doc = db_doc
            resolved_city = db_doc["city"]
            matched_specialty = detected_spec
        else:
            recommended_doc, resolved_city, matched_specialty = find_best_doctor_for_query(
                request.message, patient_city=patient_city
            )

    # 1. Emergency Safety Tripwire Check for Patients (persisted to PostgreSQL flagged_conversations)
    if not is_doctor and _detect_emergency(request.message):
        er_hospital = recommended_doc["hospital_name"] if recommended_doc else "the nearest hospital ER"
        try:
            hosp_uuid = uuid.UUID(hospital_id)
            db.add(
                FlaggedConversation(
                    hospital_id=hosp_uuid,
                    trigger_phrase=request.message[:500],
                    reason=f"Emergency symptom tripwire triggered by {request.user_name} ({resolved_city})",
                    severity=TriageSeverity.CRITICAL,
                    status=TriageStatus.PENDING_REVIEW,
                )
            )
            db.add(
                AuditLog(
                    hospital_id=hosp_uuid,
                    actor_role=request.user_role,
                    action="EMERGENCY_TRIAGE_FLAGGED",
                    entity_type="chat",
                    details={"user_name": request.user_name, "city": resolved_city},
                )
            )
            await db.commit()
        except Exception as exc:
            logger.warning(f"Could not persist emergency flag to DB: {exc}")
            await db.rollback()

        first_name = (request.user_name or "there").split()[0]
        return ChatResponse(
            reply=(
                f"🚨 **Emergency Alert — Please act right away, {first_name}:**\n"
                f"Your symptoms can be a sign of an urgent medical emergency. Please sit down, rest, and call **Rescue 1122** immediately "
                f"or have someone take you to the nearest Emergency Room at **{er_hospital}** in {resolved_city} (do not drive yourself).\n\n"
                "While waiting for help, are you also experiencing sweating, shortness of breath, dizziness, or pain spreading to your arm or jaw?"
            ),
            is_emergency=True,
            recommended_doctor=recommended_doc,
            sources=[
                {"doc": f"Acute Triage Guidelines ({resolved_city})", "section": "Emergency Protocol", "confidence": 0.99}
            ],
            suggested_actions=["Call Rescue 1122", "Proceed to Nearest ER", "Contact Attending Physician"],
            timestamp=now_str,
        )

    # 2. Retrieve grounded passages from separate FAISS vector index
    rag_hits: list[dict[str, Any]] = []
    try:
        rag_hits = search_hospital_kb(hospital_id, request.message, top_k=3)
    except Exception as exc:
        logger.warning(f"FAISS RAG search skipped: {exc}")

    rag_context = "\n".join(f"- [{h['doc']}]: {h['text']}" for h in rag_hits)

    if is_doctor:
        voice_rule = (
            "VOICE MODE: Reply in MAXIMUM 2 short, direct spoken sentences. No markdown, no bullet points, no filler. "
            if request.voice_mode
            else ""
        )
        system_prompt = (
            f"IDENTITY RULE: Your name is Jarvis, the MediAssist AI Clinical Decision Support (CDSS) assistant for licensed physicians in Pakistan. "
            f"NEVER say you are ChatGPT or OpenAI. "
            f"{doctor_profile_ctx} "
            f"{f'Hospital KB Context:{chr(10)}{rag_context}{chr(10)}' if rag_context else ''}"
            f"STRICT INSTRUCTIONS: {voice_rule}"
            f"1. Respond peer-to-peer to the physician with concise clinical reasoning, differential diagnosis, or diagnostic workup. "
            f"2. NEVER recommend booking a doctor or refer the physician to another doctor. "
            f"3. NEVER use filler introductions."
        )
    else:
        doc_info_text = ""
        if recommended_doc:
            doc_info_text = (
                f"Available doctor in {resolved_city}: {recommended_doc['name']} "
                f"({recommended_doc['specialty']} at {recommended_doc['hospital_name']}, Fee: Rs. {recommended_doc['fee_pkr']:,}). "
            )

        voice_rule = (
            "VOICE MODE: Reply in MAXIMUM 2 short, direct spoken sentences (under 35 words). No markdown, no bullet points, no filler. "
            if request.voice_mode
            else ""
        )
        system_prompt = (
            f"IDENTITY RULE: Your name is Jarvis from MediAssist AI, a warm, empathetic, and medically responsible clinical assistant for patients in Pakistan. "
            f"NEVER say you are ChatGPT or OpenAI. "
            f"Patient name: {request.user_name} (City: {resolved_city}). "
            f"{doc_info_text}"
            f"{f'Hospital KB Context:{chr(10)}{rag_context}{chr(10)}' if rag_context else ''}"
            f"INSTRUCTIONS: {voice_rule}"
            f"1. Reply in MAXIMUM 3 short, warm, direct sentences (under 65 words). "
            f"2. NEVER use markdown headings (###), horizontal rules (---), or long numbered lists. Write plain, natural sentences. "
            f"3. Ground your advice briefly in the Hospital KB Context when relevant and ask 1 quick follow-up question. "
            f"4. If a doctor is provided above, mention {recommended_doc['name'] if recommended_doc else 'a specialist'} naturally and invite the patient to book a slot below. "
            f"5. If the patient mentions specific medications (e.g., Panadol, Risek, Aspirin, Lipiget), name those exact medications in your answer (note: Panadol + Risek have no adverse interaction; Aspirin + Lipiget have no adverse interaction). "
            f"6. Never diagnose definitively or prescribe controlled medications."
        )

    # 4. Check for external LLM API if configured (Groq circular key rotation -> OpenAI -> fallback)
    llm_reply: str | None = None
    groq_keys = settings.get_groq_api_keys()
    if groq_keys:
        llm_reply = await _call_groq_api(
            groq_keys,
            system_prompt,
            request.message,
            request.history,
            voice_mode=request.voice_mode,
        )
    if not llm_reply and settings.OPENAI_API_KEY.strip():
        llm_reply = await _call_openai_api(settings.OPENAI_API_KEY.strip(), system_prompt, request.message, request.history)

    # 5. If LLM API didn't return or isn't configured, use intelligent clinical fallback
    if not llm_reply:
        llm_reply = _intelligent_clinical_fallback(
            request.message,
            request.user_name,
            request.user_role,
            request.hospital_name,
            resolved_city,
            recommended_doc,
            request.history,
            rag_hits,
        )

    if not is_doctor and recommended_doc and recommended_doc["name"] not in llm_reply:
        llm_reply = (
            f"{llm_reply}\n\nRecommended specialist in {recommended_doc['city']}: "
            f"**{recommended_doc['name']}** ({recommended_doc['specialty']} at {recommended_doc['hospital_name']}, "
            f"Fee: Rs. {recommended_doc['fee_pkr']:,}) — select a slot below to book."
        )

    if is_doctor:
        suggested = ["Review Lab Workup", "Check Clinical Protocols", "Open XAI Evidence"]
    else:
        suggested = ["Book Appointment", "Check Drug Safety", "Find Specialists"]
        if recommended_doc:
            suggested = [f"Book {recommended_doc['name']}", "View Consultation Slots", "Check Drug Safety"]

    sources = (
        [{"doc": h["doc"], "section": h["section"], "confidence": h["confidence"]} for h in rag_hits]
        if rag_hits
        else [{"doc": f"Clinical Guidelines ({resolved_city})", "section": f"{matched_specialty} Care Protocols", "confidence": 0.95}]
    )

    try:
        db.add(
            AuditLog(
                hospital_id=uuid.UUID(hospital_id),
                actor_role=request.user_role,
                action="AI_RAG_QUERY",
                entity_type="chat",
                details={
                    "user_name": request.user_name,
                    "rag_hits": len(rag_hits),
                    "sources": [s["doc"] for s in sources],
                },
            )
        )
        await db.commit()
    except Exception:
        await db.rollback()

    return ChatResponse(
        reply=llm_reply,
        is_emergency=False,
        recommended_doctor=recommended_doc,
        sources=sources,
        suggested_actions=suggested,
        timestamp=now_str,
    )
