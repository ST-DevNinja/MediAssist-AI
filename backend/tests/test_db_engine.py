import pytest
from sqlalchemy import text

from app.core.database import check_db_connection, get_db


@pytest.mark.asyncio
async def test_database_connection_probe() -> None:
    """Verifies the async engine can connect to the configured database."""
    connected = await check_db_connection()
    assert connected is True


@pytest.mark.asyncio
async def test_get_db_yields_working_session() -> None:
    """Verifies get_db yields an AsyncSession capable of executing queries."""
    gen = get_db()
    session = await anext(gen)
    try:
        result = await session.execute(text("SELECT 1"))
        assert result.scalar_one() == 1
    finally:
        await gen.aclose()
