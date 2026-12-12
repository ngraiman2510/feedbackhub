"""Application settings.

Values come from real environment variables first, then from the `.env` file in the project
root. The file is optional, so containers can rely on environment variables alone. An empty
value means "not configured" and falls back to the default.
"""

import json
from pathlib import Path
from typing import Annotated, Any, Literal

from pydantic import Field, SecretStr, ValidationInfo, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

# <project root>/backend/app/config.py. In Docker this path simply has no .env file.
ENV_FILE = Path(__file__).resolve().parent.parent.parent / ".env"


class Settings(BaseSettings):
    """All configuration for the backend. Read secrets with `.get_secret_value()`."""

    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
        # Without this, a validation error at startup would print the values it received.
        hide_input_in_errors=True,
    )

    APP_NAME: str = "FeedbackHub"
    LOG_LEVEL: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    RATE_LIMIT_ENABLED: bool = True

    # Database. These are plain strings because SQLAlchemy needs them, but they hold a
    # password: never log them.
    DATABASE_URL: str = Field(min_length=1, repr=False)
    TEST_DATABASE_URL: str = Field(default="", repr=False)

    # Auth
    SECRET_KEY: SecretStr = Field(min_length=1)
    ALGORITHM: Literal["HS256", "HS384", "HS512"] = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(default=30, gt=0)
    REFRESH_TOKEN_EXPIRE_DAYS: int = Field(default=7, gt=0)

    # Google OAuth
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: SecretStr = SecretStr("")

    # Gmail
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: SecretStr = SecretStr("")
    EMAIL_FROM_NAME: str = "FeedbackHub"
    PASSWORD_RESET_EXPIRE_MINUTES: int = Field(default=30, gt=0)

    # OpenAI
    OPENAI_API_KEY: SecretStr = SecretStr("")
    SENTIMENT_MODEL: str = "gpt-6-luna"

    # URLs. NoDecode hands the raw string to `_parse_origins`, so an empty value is allowed.
    FRONTEND_URL: str = "http://localhost:3000"
    ALLOWED_ORIGINS: Annotated[list[str], NoDecode] = ["http://localhost:3000"]

    @field_validator("*", mode="before")
    @classmethod
    def _empty_means_default(cls, value: Any, info: ValidationInfo) -> Any:
        """Replace an empty value with the field's default, if it has one."""
        if isinstance(value, str) and not value.strip() and info.field_name is not None:
            field = cls.model_fields[info.field_name]
            if not field.is_required():
                return field.get_default(call_default_factory=False)
        return value

    @field_validator("SECRET_KEY")
    @classmethod
    def _check_secret_key(cls, value: SecretStr) -> SecretStr:
        """Refuse placeholder or short keys, which would let anyone sign valid tokens."""
        key = value.get_secret_value()
        if "change-in-production" in key or key.startswith("your-") or len(key) < 32:
            raise ValueError("SECRET_KEY must be a random value of at least 32 characters")
        return value

    @field_validator("ALLOWED_ORIGINS", mode="before")
    @classmethod
    def _parse_origins(cls, value: Any) -> Any:
        """Accept a JSON list or a comma-separated string."""
        if not isinstance(value, str) or not value.strip():
            return value
        if value.strip().startswith("["):
            return json.loads(value)
        return [origin.strip() for origin in value.split(",") if origin.strip()]

    @field_validator("ALLOWED_ORIGINS")
    @classmethod
    def _check_origins(cls, value: list[str]) -> list[str]:
        """Reject the wildcard, which is unsafe together with credentials."""
        if "*" in value:
            raise ValueError("ALLOWED_ORIGINS must list exact origins, not '*'")
        return [origin.rstrip("/") for origin in value]

    @field_validator("FRONTEND_URL")
    @classmethod
    def _strip_trailing_slash(cls, value: str) -> str:
        """Let callers build links as `{FRONTEND_URL}/path`."""
        return value.rstrip("/")

    @field_validator("LOG_LEVEL", mode="before")
    @classmethod
    def _uppercase_level(cls, value: Any) -> Any:
        """Accept lowercase level names."""
        return value.upper() if isinstance(value, str) else value

    @property
    def google_configured(self) -> bool:
        """Whether Google login can be offered."""
        return bool(self.GOOGLE_CLIENT_ID and self.GOOGLE_CLIENT_SECRET.get_secret_value())

    @property
    def smtp_configured(self) -> bool:
        """Whether password reset emails can be sent."""
        return bool(self.SMTP_HOST and self.SMTP_USERNAME and self.SMTP_PASSWORD.get_secret_value())

    @property
    def openai_configured(self) -> bool:
        """Whether sentiment analysis can call OpenAI."""
        return bool(self.OPENAI_API_KEY.get_secret_value())


settings = Settings()
