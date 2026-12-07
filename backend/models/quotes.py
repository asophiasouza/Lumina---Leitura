from datetime import datetime, timezone
import uuid
from pydantic import BaseModel, Field


class QuoteCreate(BaseModel):
    book_id: str
    text: str = Field(min_length=1, max_length=1000)
    page: int | None = Field(default=None, ge=1)
    tags: list[str] = Field(default_factory=list, max_length=8)


class QuoteUpdate(BaseModel):
    favorite: bool | None = None


class Quote(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    book_id: str
    book_title: str
    text: str
    page: int | None = None
    tags: list[str] = Field(default_factory=list)
    favorite: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
