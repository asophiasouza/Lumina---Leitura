from datetime import datetime, timezone
import uuid
from pydantic import BaseModel, Field


class ChallengeUpdate(BaseModel):
    theme: str = Field(min_length=2, max_length=120)
    target_pages: int = Field(ge=1, le=100000)
    accent: str = Field(default="#E05A47", max_length=20)


class Challenge(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    month: str
    theme: str
    target_pages: int
    pages_read: int = 0
    accent: str = "#E05A47"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
