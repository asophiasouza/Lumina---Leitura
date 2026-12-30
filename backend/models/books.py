from datetime import datetime, timezone
from typing import Literal
import uuid

from pydantic import BaseModel, Field, field_validator

BookStatus = Literal["unread", "reading", "finished"]
MAX_COVER_LENGTH = 500_000  # ~375 KB em imagem base64
MAX_AESTHETIC_LENGTH = 450_000  # ~335 KB em imagem base64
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


def validate_optional_text(value: str | None, max_length: int) -> str | None:
    if not value:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    return cleaned[:max_length]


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
    reading_year: int | None = Field(default=None, ge=1900, le=2100)
    shelf: str | None = Field(default=None, max_length=60)
    shelf_order: int = Field(default=0, ge=0)
    rating: int | None = Field(default=None, ge=1, le=5)
    favorite: bool = False

    @field_validator("cover_url")
    @classmethod
    def check_cover_url(cls, value: str | None) -> str | None:
        return validate_cover_url(value)

    @field_validator("review")
    @classmethod
    def check_review(cls, value: str | None) -> str | None:
        return validate_review(value)

    @field_validator("shelf")
    @classmethod
    def clean_shelf(cls, value: str | None) -> str | None:
        return validate_optional_text(value, 60)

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
    reading_year: int | None = Field(default=None, ge=1900, le=2100)
    shelf: str | None = Field(default=None, max_length=60)
    shelf_order: int | None = Field(default=None, ge=0)
    rating: int | None = Field(default=None, ge=1, le=5)
    favorite: bool | None = None

    @field_validator("cover_url")
    @classmethod
    def check_cover_url(cls, value: str | None) -> str | None:
        return validate_cover_url(value)

    @field_validator("review")
    @classmethod
    def check_review(cls, value: str | None) -> str | None:
        return validate_review(value)

    @field_validator("shelf")
    @classmethod
    def clean_shelf(cls, value: str | None) -> str | None:
        return validate_optional_text(value, 60)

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


class CustomShelfCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Informe um nome para a prateleira")
        return cleaned[:60]


class CustomShelf(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    name: str
    order: int = 0
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class BookReorderItem(BaseModel):
    book_id: str = Field(min_length=1, max_length=100)
    shelf_order: int = Field(ge=0)
    reading_year: int | None = Field(default=None, ge=1900, le=2100)
    genre: str | None = Field(default=None, max_length=80)
    shelf: str | None = Field(default=None, max_length=60)

    @field_validator("shelf")
    @classmethod
    def clean_shelf(cls, value: str | None) -> str | None:
        return validate_optional_text(value, 60)

    @field_validator("genre")
    @classmethod
    def clean_genre(cls, value: str | None) -> str | None:
        return validate_optional_text(value, 80)


class BookReorderRequest(BaseModel):
    items: list[BookReorderItem] = Field(min_length=1, max_length=500)


class AestheticImage(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    image_url: str
    caption: str | None = Field(default=None, max_length=160)

    @field_validator("image_url")
    @classmethod
    def check_image_url(cls, value: str) -> str:
        cleaned = (value or "").strip()
        if cleaned.lower().startswith("http://"):
            cleaned = f"https://{cleaned[7:]}"
        elif cleaned.startswith("//"):
            cleaned = f"https:{cleaned}"
        if not (cleaned.startswith("https://") or cleaned.startswith("data:image/")):
            raise ValueError("A imagem de aesthetic deve ser válida")
        if len(cleaned) > MAX_AESTHETIC_LENGTH:
            raise ValueError("A imagem de aesthetic é muito grande")
        return cleaned

    @field_validator("caption")
    @classmethod
    def clean_caption(cls, value: str | None) -> str | None:
        return validate_optional_text(value, 160)


class SoundtrackItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str = Field(min_length=1, max_length=120)
    url: str = Field(min_length=5, max_length=500)
    note: str | None = Field(default=None, max_length=160)

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Informe um nome para a música ou playlist")
        return cleaned

    @field_validator("url")
    @classmethod
    def check_url(cls, value: str) -> str:
        cleaned = value.strip()
        if cleaned.lower().startswith("http://"):
            cleaned = f"https://{cleaned[7:]}"
        elif not cleaned.lower().startswith("https://"):
            cleaned = f"https://{cleaned}"
        if len(cleaned) > 500 or "." not in cleaned:
            raise ValueError("Informe um link válido para a música ou playlist")
        return cleaned

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str | None) -> str | None:
        return validate_optional_text(value, 160)


class BookUniverseUpdate(BaseModel):
    aesthetics: list[AestheticImage] = Field(default_factory=list, max_length=16)
    soundtrack: list[SoundtrackItem] = Field(default_factory=list, max_length=12)
    vibe_notes: str | None = Field(default=None, max_length=2000)

    @field_validator("vibe_notes")
    @classmethod
    def clean_vibe_notes(cls, value: str | None) -> str | None:
        return validate_optional_text(value, 2000)


class BookUniverse(BookUniverseUpdate):
    book_id: str
    user_id: str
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
