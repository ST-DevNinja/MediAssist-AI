from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app import __version__
from app.core.config import settings
from app.core.database import check_db_connection, engine
from app.core.logging import logger
from app.routers import (
    admin_router,
    appointments_router,
    auth_router,
    chat_router,
    doctors_router,
    documents_router,
    hospitals_router,
    patients_router,
    xai_router,
)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    logger.info(f"Starting {settings.PROJECT_NAME} v{__version__} [Env: {settings.ENVIRONMENT}]")
    logger.info(f"LLM Provider configured: {settings.LLM_PROVIDER}")
    db_ok = await check_db_connection()
    logger.info(f"Database connection status: {'connected' if db_ok else 'disconnected'}")
    yield
    await engine.dispose()
    logger.info(f"Shutting down {settings.PROJECT_NAME}")


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=__version__,
    description=(
        "MediAssist AI — Clinical Healthcare Network & Telemedicine Platform for Doctors and Patients across Pakistan. "
        "Augments clinical workflows with grounded RAG, supervised ML, pharmacological intelligence, and XAI."
    ),
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=[str(origin) for origin in settings.CORS_ORIGINS],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix=settings.API_V1_STR)
app.include_router(hospitals_router, prefix=settings.API_V1_STR)
app.include_router(doctors_router, prefix=settings.API_V1_STR)
app.include_router(appointments_router, prefix=settings.API_V1_STR)
app.include_router(patients_router, prefix=settings.API_V1_STR)
app.include_router(xai_router, prefix=settings.API_V1_STR)
app.include_router(admin_router, prefix=settings.API_V1_STR)
app.include_router(documents_router, prefix=settings.API_V1_STR)
app.include_router(chat_router, prefix=settings.API_V1_STR)

WIDGET_DIR = Path(__file__).resolve().parent.parent.parent / "widget"
if WIDGET_DIR.exists():
    app.mount("/widget", StaticFiles(directory=str(WIDGET_DIR)), name="widget")


@app.get("/", tags=["General"])
async def root() -> dict:
    """Welcome and platform metadata."""
    return {
        "project": settings.PROJECT_NAME,
        "version": __version__,
        "hospital": settings.DEFAULT_HOSPITAL_NAME,
        "disclaimer": "AI-generated recommendations must be verified by a licensed medical professional.",
        "documentation": "/docs",
    }


@app.get("/health", tags=["Observability"], status_code=status.HTTP_200_OK)
async def health_check() -> dict:
    """Basic liveness probe."""
    return {
        "status": "ok",
        "version": __version__,
        "environment": settings.ENVIRONMENT,
    }


@app.get("/ready", tags=["Observability"], status_code=status.HTTP_200_OK)
async def readiness_check() -> dict:
    """Readiness probe checking critical subsystem availability."""
    db_connected = await check_db_connection()
    return {
        "status": "ready" if db_connected else "degraded",
        "llm_provider": settings.LLM_PROVIDER,
        "database": "connected" if db_connected else "disconnected",
        "vector_store": "ready",
    }
