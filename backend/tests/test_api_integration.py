"""End-to-end API integration tests for Auth, RBAC, Booking, EHR, Admin, and FAISS RAG."""

import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np
import pytest
from httpx import AsyncClient
from sqlalchemy import delete

from app.core.config import settings
from app.core.database import async_session_maker
from app.models import Appointment, AuditLog, EmailOTP, Patient, User, VitalRecord
from app.services import rag_service


async def _login(async_client: AsyncClient, identifier: str, password: str) -> dict:
    resp = await async_client.post(
        "/api/v1/auth/login",
        json={"identifier": identifier, "password": password},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


def _future_weekday_slot(days_ahead: int = 7, hour: int = 11, minute: int = 0) -> datetime:
    dt = (datetime.now(UTC) + timedelta(days=days_ahead)).replace(
        hour=hour, minute=minute, second=0, microsecond=0
    )
    while dt.weekday() >= 5:
        dt += timedelta(days=1)
    return dt


@pytest.mark.asyncio
async def test_auth_login_me_and_rbac(async_client: AsyncClient) -> None:
    """Verifies JWT login, /me hydration, 401 unauthenticated, and 403 RBAC."""
    unauth = await async_client.get("/api/v1/auth/me")
    assert unauth.status_code == 401

    pat_data = await _login(async_client, "ahmed@mediassist.pk", "Patient@123")
    headers = {"Authorization": f"Bearer {pat_data['access_token']}"}

    me = await async_client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["role"] == "patient"
    assert me.json()["patient_id"] is not None

    forbidden = await async_client.get("/api/v1/admin/audit-logs", headers=headers)
    assert forbidden.status_code == 403


@pytest.mark.asyncio
async def test_hospitals_and_doctors_directory(async_client: AsyncClient) -> None:
    """Verifies hospitals, departments, and approved doctors endpoints."""
    h_resp = await async_client.get("/api/v1/hospitals")
    assert h_resp.status_code == 200
    hospitals = h_resp.json()
    assert len(hospitals) >= 1

    d_resp = await async_client.get("/api/v1/doctors", params={"city": "Islamabad"})
    assert d_resp.status_code == 200
    doctors = d_resp.json()
    assert any("Dr. Ali Khan" in d["name"] for d in doctors)


@pytest.mark.asyncio
async def test_appointment_book_conflict_and_cancel_over_http(async_client: AsyncClient) -> None:
    """Verifies transactional booking, 409 double-booking protection, and cancellation."""
    pat_data = await _login(async_client, "ahmed@mediassist.pk", "Patient@123")
    headers = {"Authorization": f"Bearer {pat_data['access_token']}"}

    doctors = (await async_client.get("/api/v1/doctors")).json()
    doctor_id = doctors[0]["id"]
    slot = _future_weekday_slot(days_ahead=9, hour=14, minute=0).isoformat()

    book1 = await async_client.post(
        "/api/v1/appointments",
        headers=headers,
        json={"doctor_id": doctor_id, "scheduled_at": slot, "reason": "API integration test"},
    )
    assert book1.status_code == 201, book1.text
    apt_id = book1.json()["id"]

    try:
        # Second booking for same doctor + slot must return 409 Conflict
        book2 = await async_client.post(
            "/api/v1/appointments",
            headers=headers,
            json={"doctor_id": doctor_id, "scheduled_at": slot, "reason": "Double booking attempt"},
        )
        assert book2.status_code == 409

        # Cancel with reason
        cancel_resp = await async_client.patch(
            f"/api/v1/appointments/{apt_id}/cancel",
            headers=headers,
            json={"cancellation_reason": "Testing cancellation workflow"},
        )
        assert cancel_resp.status_code == 200
        assert cancel_resp.json()["status"] == "cancelled"
    finally:
        async with async_session_maker() as cleanup:
            await cleanup.execute(delete(AuditLog).where(AuditLog.entity_id == apt_id))
            await cleanup.execute(delete(Appointment).where(Appointment.id == uuid.UUID(apt_id)))
            await cleanup.commit()


@pytest.mark.asyncio
async def test_patient_records_and_vitals_logging(async_client: AsyncClient) -> None:
    """Verifies patient EHR retrieval and vitals creation."""
    pat_data = await _login(async_client, "ahmed@mediassist.pk", "Patient@123")
    headers = {"Authorization": f"Bearer {pat_data['access_token']}"}

    vital_resp = await async_client.post(
        "/api/v1/patients/me/vitals",
        headers=headers,
        json={"systolic_bp": 128, "diastolic_bp": 82, "heart_rate": 76, "temperature_f": 98.4},
    )
    assert vital_resp.status_code == 201
    vital_id = vital_resp.json()["id"]

    try:
        records = await async_client.get("/api/v1/patients/me/records", headers=headers)
        assert records.status_code == 200
        body = records.json()
        assert body["mrn"] == "MRN #78421"
        assert any(v["id"] == vital_id for v in body["vitals"])
    finally:
        async with async_session_maker() as cleanup:
            await cleanup.execute(delete(VitalRecord).where(VitalRecord.id == uuid.UUID(vital_id)))
            await cleanup.commit()


def test_separate_faiss_rag_indexing_and_search(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Verifies FAISS indexing and semantic search stay isolated in separate index files."""
    monkeypatch.setattr(settings, "FAISS_INDEX_DIR", str(tmp_path))

    def fake_encode(texts: list[str]) -> np.ndarray:
        vecs = []
        for t in texts:
            v = np.zeros(8, dtype=np.float32)
            v[0] = 1.0 if "cardiology" in t.lower() or "chest" in t.lower() else 0.1
            v[1] = 1.0 if "pediatric" in t.lower() else 0.1
            v /= np.linalg.norm(v)
            vecs.append(v)
        return np.vstack(vecs)

    monkeypatch.setattr(rag_service, "encode_texts", fake_encode)

    count = rag_service.index_document_chunks(
        "test-hospital",
        "Cardiology SOP",
        ["Cardiology triage for chest pain requires immediate 12-lead ECG."],
    )
    assert count == 1
    assert (tmp_path / "test-hospital.index").exists()

    hits = rag_service.search_hospital_kb("test-hospital", "chest pain cardiology", top_k=2)
    assert len(hits) == 1
    assert hits[0]["doc"] == "Cardiology SOP"


@pytest.mark.asyncio
async def test_xai_evidence_endpoint_for_doctor(async_client: AsyncClient) -> None:
    """Verifies doctors can retrieve indexed KB docs and PostgreSQL audit logs via /xai/evidence."""
    doc_data = await _login(async_client, "dr.ali@mediassist.pk", "Doctor@123")
    headers = {"Authorization": f"Bearer {doc_data['access_token']}"}

    resp = await async_client.get("/api/v1/xai/evidence", headers=headers)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert len(body["kb_documents"]) >= 1
    assert len(body["audit_logs"]) >= 1

    pred_resp = await async_client.post(
        "/api/v1/xai/predict-heart-disease",
        headers=headers,
        json={
            "age": 52,
            "sex_male": 1,
            "systolic_bp": 145,
            "cholesterol_ldl": 162,
            "fasting_glucose": 142,
            "heart_rate": 88,
            "bmi": 27.4,
            "chest_pain_exertional": 1,
            "smoker": 0,
            "diabetes": 1,
        },
    )
    assert pred_resp.status_code == 200, pred_resp.text
    pred = pred_resp.json()
    assert 0.0 <= pred["risk_probability"] <= 1.0
    assert pred["risk_tier"] in ("LOW", "MEDIUM", "HIGH")
    assert len(pred["shap_contributions"]) > 0
    assert pred["model_metrics"]["test_roc_auc"] > 0.8


@pytest.mark.asyncio
async def test_admin_endpoints_and_audit_logs(async_client: AsyncClient) -> None:
    """Verifies Admin can query pending doctors, flagged chats, and audit logs."""
    adm_data = await _login(async_client, "admin@mediassistai", "admin@main")
    headers = {"Authorization": f"Bearer {adm_data['access_token']}"}

    pending = await async_client.get("/api/v1/admin/doctors/pending", headers=headers)
    assert pending.status_code == 200

    flags = await async_client.get("/api/v1/admin/flagged-chats", headers=headers)
    assert flags.status_code == 200

    logs = await async_client.get("/api/v1/admin/audit-logs", headers=headers)
    assert logs.status_code == 200
    assert len(logs.json()) >= 1


@pytest.mark.asyncio
async def test_doctor_schedule_and_open_slots(async_client: AsyncClient) -> None:
    """Verifies Doctor schedule listing and public open-slot calculation."""
    doc_data = await _login(async_client, "dr.ali@mediassist.pk", "Doctor@123")
    headers = {"Authorization": f"Bearer {doc_data['access_token']}"}
    doctor_id = doc_data["user"]["doctor_id"]

    scheds = await async_client.get("/api/v1/doctors/me/schedules", headers=headers)
    assert scheds.status_code == 200
    assert len(scheds.json()) >= 1

    target_date = _future_weekday_slot(days_ahead=10).date().isoformat()
    slots = await async_client.get(f"/api/v1/doctors/{doctor_id}/slots", params={"target_date": target_date})
    assert slots.status_code == 200
    assert len(slots.json()) >= 1


@pytest.mark.asyncio
async def test_idor_isolation_between_patients(
    async_client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Verifies a second patient cannot read another patient's EHR records."""
    monkeypatch.setattr(settings, "SMTP_EMAIL", "")
    pat1 = await _login(async_client, "ahmed@mediassist.pk", "Patient@123")
    pat1_id = pat1["user"]["patient_id"]

    reg_email = f"idor_test_{uuid.uuid4().hex[:8]}@mediassist.pk"
    reg_payload = {
        "full_name": "IDOR Test Patient",
        "email": reg_email,
        "password": "TestUser@123",
        "role": "patient",
        "city": "Islamabad",
    }
    first_resp = await async_client.post("/api/v1/auth/register", json=reg_payload)
    assert first_resp.status_code == 201, first_resp.text

    # Re-registering before OTP verification replaces stale unverified user cleanly
    reg_resp = await async_client.post("/api/v1/auth/register", json=reg_payload)
    assert reg_resp.status_code == 201, reg_resp.text
    pat2_token = reg_resp.json()["access_token"]
    pat2_user_id = reg_resp.json()["user"]["id"]
    pat2_id = reg_resp.json()["user"]["patient_id"]

    try:
        forbidden = await async_client.get(
            f"/api/v1/patients/{pat1_id}/records",
            headers={"Authorization": f"Bearer {pat2_token}"},
        )
        assert forbidden.status_code == 403

        # Unverified user cannot log in until OTP is verified
        unverified_login = await async_client.post(
            "/api/v1/auth/login",
            json={"identifier": reg_email, "password": "TestUser@123"},
        )
        assert unverified_login.status_code == 403

        dev_otp = reg_resp.json().get("dev_otp")
        assert dev_otp is not None
        verify_resp = await async_client.post(
            "/api/v1/auth/verify-otp",
            json={"email": reg_email, "otp_code": dev_otp},
        )
        assert verify_resp.status_code == 200

        verified_login = await async_client.post(
            "/api/v1/auth/login",
            json={"identifier": reg_email, "password": "TestUser@123"},
        )
        assert verified_login.status_code == 200
    finally:
        async with async_session_maker() as cleanup:
            await cleanup.execute(delete(EmailOTP).where(EmailOTP.user_id == uuid.UUID(pat2_user_id)))
            await cleanup.execute(delete(AuditLog).where(AuditLog.actor_user_id == uuid.UUID(pat2_user_id)))
            await cleanup.execute(delete(Patient).where(Patient.id == uuid.UUID(pat2_id)))
            await cleanup.execute(delete(User).where(User.id == uuid.UUID(pat2_user_id)))
            await cleanup.commit()
