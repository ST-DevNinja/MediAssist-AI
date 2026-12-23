from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Project root path resolution
ROOT_DIR = Path(__file__).resolve().parent.parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application
    PROJECT_NAME: str = "MediAssist AI"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_V1_STR: str = "/api/v1"

    # Security & Tokens
    SECRET_KEY: str = "mediassist-super-secret-jwt-key-air-university-2026-production-grade"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    OTP_EXPIRE_MINUTES: int = 10

    # Gmail / SMTP Email OTP
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_EMAIL: str = ""
    SMTP_APP_PASSWORD: str = ""

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgrespassword@localhost:5432/mediassist_db"
    SQLITE_FALLBACK_URL: str = "sqlite+aiosqlite:///./mediassist_dev.db"

    # LLM Settings
    LLM_PROVIDER: str = "groq"  # mock | groq | gemini | openai | ollama
    GROQ_API_KEY: str = ""
    GROQ_API_KEY_2: str = ""
    GROQ_API_KEY_3: str = ""
    GROQ_API_KEY_4: str = ""
    GROQ_API_KEY_5: str = ""
    GROQ_API_KEY_6: str = ""
    GROQ_API_KEY_7: str = ""
    GROQ_MODEL: str = "openai/gpt-oss-120b"

    def get_groq_api_keys(self) -> list[str]:
        """Return all configured non-empty Groq API keys in rotation order."""
        raw = [
            self.GROQ_API_KEY,
            self.GROQ_API_KEY_2,
            self.GROQ_API_KEY_3,
            self.GROQ_API_KEY_4,
            self.GROQ_API_KEY_5,
            self.GROQ_API_KEY_6,
            self.GROQ_API_KEY_7,
        ]
        seen: set[str] = set()
        keys: list[str] = []
        for k in raw:
            cleaned = k.strip()
            if cleaned and cleaned not in seen:
                seen.add(cleaned)
                keys.append(cleaned)
        return keys
    GEMINI_API_KEY: str = ""
    OPENAI_API_KEY: str = ""
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "llama3.2:latest"

    # OpenFDA
    OPENFDA_BASE_URL: str = "https://api.fda.gov/drug/label.json"
    OPENFDA_CACHE_TTL_HOURS: int = 24

    # Storage Paths
    DATA_DIR: str = str(ROOT_DIR / "data")
    FAISS_INDEX_DIR: str = str(ROOT_DIR / "data" / "indices")
    SAVED_MODELS_DIR: str = str(ROOT_DIR / "backend" / "ml" / "saved_models")
    EMBEDDING_MODEL_NAME: str = "sentence-transformers/all-MiniLM-L6-v2"

    # Tenant Defaults
    DEFAULT_HOSPITAL_ID: str = "00000000-0000-0000-0000-000000000001"
    DEFAULT_HOSPITAL_NAME: str = "MediAssist Healthcare Network"

    # CORS
    CORS_ORIGINS: str | list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://localhost:8000",
    ]

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: str | list[str]) -> list[str]:
        if isinstance(v, str):
            return [i.strip() for i in v.split(",") if i.strip()]
        return v

    @field_validator("DATA_DIR", "FAISS_INDEX_DIR", "SAVED_MODELS_DIR", mode="after")
    @classmethod
    def resolve_relative_storage_paths(cls, v: str) -> str:
        p = Path(v)
        if not p.is_absolute():
            return str((ROOT_DIR / p).resolve())
        return v


settings = Settings()
