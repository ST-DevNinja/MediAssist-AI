import logging
import sys
from typing import Any


class StructuredFormatter(logging.Formatter):
    """Formats log records as structured text for development and production observability."""

    def format(self, record: logging.LogRecord) -> str:
        log_data: dict[str, Any] = {
            "timestamp": self.formatTime(record, self.datefmt),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        if hasattr(record, "request_id"):
            log_data["request_id"] = record.request_id
        if record.exc_info:
            log_data["exception"] = self.formatException(record.exc_info)
        return f"[{log_data['timestamp']}] [{log_data['level']}] [{log_data['logger']}] {log_data['message']}"


def setup_logging(level: str = "INFO") -> logging.Logger:
    """Configures root logger with standardized formatting."""
    logger = logging.getLogger("mediassist")
    logger.setLevel(getattr(logging, level.upper(), logging.INFO))

    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(StructuredFormatter(datefmt="%Y-%m-%d %H:%M:%S"))
        logger.addHandler(handler)

    # Silence verbose 3rd party loggers
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
    logging.getLogger("httpx").setLevel(logging.WARNING)
    return logger


logger = setup_logging()
