"""Logging setup."""

import logging

from app.config import settings

# These log request details at INFO or DEBUG, which can include customer text sent to OpenAI.
_QUIET_LOGGERS = ("openai", "httpx", "httpx2", "httpcore", "httpcore2")


def setup_logging() -> None:
    """Configure the root logger from LOG_LEVEL."""
    logging.basicConfig(
        level=settings.LOG_LEVEL,
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )
    for name in _QUIET_LOGGERS:
        logging.getLogger(name).setLevel(logging.WARNING)
