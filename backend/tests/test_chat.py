import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_chat_endpoint_normal_flow(async_client: AsyncClient) -> None:
    """Verifies that the /api/v1/chat endpoint responds with clinical reasoning and memory awareness."""
    payload = {
        "user_id": "pat-1",
        "user_name": "Ahmed Al-Farsi",
        "user_role": "patient",
        "patient_city": "Islamabad",
        "message": "Can I take Panadol with Risek?",
        "history": [
            {"sender": "assistant", "text": "Hello Ahmed, how can I help you today?"}
        ],
    }

    response = await async_client.post("/api/v1/chat", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "reply" in data
    assert "Panadol" in data["reply"] or "Risek" in data["reply"]
    assert data["is_emergency"] is False
    assert len(data["sources"]) > 0


@pytest.mark.asyncio
async def test_chat_endpoint_emergency_triage(async_client: AsyncClient) -> None:
    """Verifies that emergency symptoms trigger acute triage protocol immediately."""
    payload = {
        "user_id": "pat-1",
        "user_name": "Ahmed Al-Farsi",
        "user_role": "patient",
        "patient_city": "Islamabad",
        "message": "I have severe chest pain radiating to my left arm and jaw!",
        "history": [],
    }

    response = await async_client.post("/api/v1/chat", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["is_emergency"] is True
    assert "Rescue 1122" in data["reply"]


@pytest.mark.asyncio
async def test_chat_endpoint_location_doctor_matching(async_client: AsyncClient) -> None:
    """Verifies that queries in Lahore recommend top doctor in Lahore with their hospital/clinic details."""
    payload = {
        "user_id": "pat-1",
        "user_name": "Ahmed Al-Farsi",
        "user_role": "patient",
        "patient_city": "Lahore",
        "message": "I am experiencing heart palpitations in Lahore, who should I consult?",
        "history": [],
    }

    response = await async_client.post("/api/v1/chat", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "recommended_doctor" in data
    assert data["recommended_doctor"] is not None
    assert data["recommended_doctor"]["city"] == "Lahore"
    assert "Dr. Bilal Asif" in data["recommended_doctor"]["name"]
    assert "Punjab Institute of Cardiology" in data["recommended_doctor"]["hospital_name"]
    assert "Dr. Bilal Asif" in data["reply"]


@pytest.mark.asyncio
async def test_chat_endpoint_doctor_role_does_not_recommend_doctor(async_client: AsyncClient) -> None:
    """Verifies Doctor CDSS queries do not recommend booking a doctor."""
    payload = {
        "user_id": "doc-1",
        "user_name": "Dr. Ali Khan",
        "user_role": "doctor",
        "patient_city": "Islamabad",
        "hospital_name": "Faiz Memorial Hospital",
        "message": "Patient has exertional chest pain and elevated BP 145/92, suggest workup",
        "history": [],
    }

    response = await async_client.post("/api/v1/chat", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["recommended_doctor"] is None
    assert "Book " not in " ".join(data["suggested_actions"])
