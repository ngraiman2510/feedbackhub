"""Schemas for the Sentiment module."""

from pydantic import BaseModel


class SentimentRetryResponse(BaseModel):
    """How many failed analyses were queued to run again."""

    queued: int
