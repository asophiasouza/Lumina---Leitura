from datetime import datetime, timezone
from typing import Literal
import uuid

from pydantic import BaseModel, Field, field_validator

BookStatus = Literal["unread", "reading", "finished"]
MAX_COVER_LENGTH = 500_000  # ~375 KB em imagem base64
MAX_REVIEW_LENGTH = 1000


def validate_cover_url(value: str | None) -> str | None:
    if not value:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if cleaned.lower().startswith("http://"):
        cleaned = f"https://{cleaned[7:]}"
    elif cleaned.startswith("//"):
        cleaned = f"https:{cleaned}"
    if not (cleaned.startswith("https://") or cleaned.startswith("data:image/")):
        raise ValueError("A capa deve ser uma URL válida ou uma imagem enviada")
    if len(cleaned) > MAX_COVER_LENGTH:
        raise ValueError("A imagem da capa é muito grande")
    return cleaned


def validate_review(value: str | None) -> str | None:
    if not value:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > MAX_REVIEW_LENGTH:
        raise ValueError("A resenha pode ter no máximo 1000 caracteres")
    return cleaned


class BookBase(BaseModel):
    title: str = Field(min_length=1, max_length=180)
    author: str = Field(min_length=1, max_length=180)
    cover_url: str | None = None
    pages: int = Field(default=0, ge=0, le=100000)
    genre: str = Field(default="Ficção", max_length=80)
    status: BookStatus = "unread"
    current_page: int = Field(default=0, ge=0)
    challenge_tags: list[str] = Field(default_factory=list, max_length=20)
    review: str | None = None

    @field_validator("cover_url")
    @classmethod
    def check_cover_url(cls, value: str | None) -> str | None:
        return validate_cover_url(value)

    @field_validator("review")
    @classmethod
    def check_review(cls, value: str | None) -> str | None:
        return validate_review(value)

    @field_validator("challenge_tags")
    @classmethod
    def clean_tags(cls, value: list[str]) -> list[str]:
        return list(dict.fromkeys(tag.strip()[:80] for tag in value if tag.strip()))

    @field_validator("current_page")
    @classmethod
    def page_cannot_be_negative(cls, value: int) -> int:
        return max(0, value)


class BookCreate(BookBase):
    pass


class BookUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=180)
    author: str | None = Field(default=None, min_length=1, max_length=180)
    cover_url: str | None = None
    pages: int | None = Field(default=None, ge=0, le=100000)
    genre: str | None = Field(default=None, max_length=80)
    status: BookStatus | None = None
    current_page: int | None = Field(default=None, ge=0)
    challenge_tags: list[str] | None = Field(default=None, max_length=20)
    review: str | None = None

    @field_validator("cover_url")
    @classmethod
    def check_cover_url(cls, value: str | None) -> str | None:
        return validate_cover_url(value)

    @field_validator("review")
    @classmethod
    def check_review(cls, value: str | None) -> str | None:
        return validate_review(value)

    @field_validator("challenge_tags")
    @classmethod
    def clean_tags(cls, value: list[str] | None) -> list[str] | None:
        return None if value is None else list(dict.fromkeys(tag.strip()[:80] for tag in value if tag.strip()))


class Book(BookBase):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    progress: float = 0
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class GoogleBookResult(BaseModel):
    provider: Literal["google", "openlibrary", "saved"] = "google"
    volume_id: str
    title: str
    author: str
    cover_url: str | None = None
    pages: int = 0
    genre: str = "Ficção"
    description: str | None = None
    info_link: str | None = None


class GoogleBooksSearchResponse(BaseModel):
    items: list[GoogleBookResult]
    total_items: int
    provider: Literal["google", "openlibrary", "saved"] = "google"
    fallback: bool = False


class GoogleBookImport(BaseModel):
    volume_id: str = Field(min_length=1, max_length=100)
    status: BookStatus = "unread"
    provider: Literal["google", "openlibrary"] = "google"
    title: str | None = Field(default=None, max_length=180)
    author: str | None = Field(default=None, max_length=180)
    cover_url: str | None = None
    pages: int = Field(default=0, ge=0, le=100000)
    genre: str = Field(default="Ficção", max_length=80)


class ProgressUpdate(BaseModel):
    current_page: int = Field(ge=0)
