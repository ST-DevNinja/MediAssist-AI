import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_root_endpoint(async_client: AsyncClient) -> None:
    """Verifies that the root endpoint returns correct metadata and medical disclaimer."""
    response = await async_client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["project"] == "MediAssist AI"
    assert "disclaimer" in data
    assert "verified by a licensed medical professional" in data["disclaimer"]


@pytest.mark.asyncio
async def test_health_check(async_client: AsyncClient) -> None:
    """Verifies liveness health check."""
    response = await async_client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"


@pytest.mark.asyncio
async def test_readiness_check(async_client: AsyncClient) -> None:
    """Verifies readiness probe."""
    response = await async_client.get("/ready")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ready"


@pytest.mark.asyncio
async def test_widget_static_mount(async_client: AsyncClient) -> None:
    """Verifies standalone embeddable widget JS is served statically."""
    response = await async_client.get("/widget/embed.js")
    assert response.status_code == 200
    assert "MediAssistWidgetLoaded" in response.text
