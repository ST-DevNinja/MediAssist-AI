from .admin import router as admin_router
from .appointments import router as appointments_router
from .auth import router as auth_router
from .chat import router as chat_router
from .doctors import router as doctors_router
from .documents import router as documents_router
from .hospitals import router as hospitals_router
from .patients import router as patients_router
from .xai import router as xai_router

__all__ = [
    "admin_router",
    "appointments_router",
    "auth_router",
    "chat_router",
    "doctors_router",
    "documents_router",
    "hospitals_router",
    "patients_router",
    "xai_router",
]
