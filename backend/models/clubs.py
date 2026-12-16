from datetime import datetime, timezone
import uuid

from pydantic import BaseModel, Field, field_validator

from models.books import (
    AestheticImage,
    SoundtrackItem,
    validate_cover_url,
    validate_optional_text,
)

CLUB_MILESTONES = (25, 50, 75, 100)

READER_COLORS = [
    "#F59E0B",  # âmbar
    "#A78BFA",  # violeta
    "#34D399",  # esmeralda
    "#FB7185",  # rosa queimado
    "#38BDF8",  # azul céu
    "#FB923C",  # laranja quente
    "#818CF8",  # índigo
    "#2DD4BF",  # turquesa
]

ALLOWED_FEELINGS = {
    "alegria",
    "felicidade",
    "extase",
    "ternura",
    "confusao",
    "medo",
    "tristeza",
    "nojo",
    "choque",
    "raiva",
}


def validate_hex_color(value: str | None) -> str | None:
    if not value:
        return None
    cleaned = value.strip().upper()
    if len(cleaned) == 7 and cleaned.startswith("#"):
        try:
            int(cleaned[1:], 16)
            return cleaned
        except ValueError:
            pass
    raise ValueError("Cor da bolinha inválida")


class ClubCreate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    book_title: str = Field(min_length=1, max_length=180)
    book_author: str = Field(default="Autor desconhecido", max_length=180)
    book_cover_url: str | None = None
    book_pages: int = Field(ge=1, le=100000)
    display_name: str = Field(default="Leitor", min_length=1, max_length=60)
    avatar_url: str | None = None
    color: str | None = None

    @field_validator("name", "book_title", "book_author", "display_name")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Campo obrigatório")
        return cleaned

    @field_validator("book_cover_url", "avatar_url")
    @classmethod
    def check_urls(cls, value: str | None) -> str | None:
        return validate_cover_url(value)

    @field_validator("color")
    @classmethod
    def check_color(cls, value: str | None) -> str | None:
        return validate_hex_color(value)


class ClubJoin(BaseModel):
    invite_code: str = Field(min_length=4, max_length=24)
    display_name: str = Field(default="Leitor", min_length=1, max_length=60)
    avatar_url: str | None = None
    color: str | None = None

    @field_validator("invite_code")
    @classmethod
    def normalize_code(cls, value: str) -> str:
        return value.strip().upper()

    @field_validator("display_name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        return cleaned or "Leitor"

    @field_validator("avatar_url")
    @classmethod
    def check_avatar(cls, value: str | None) -> str | None:
        return validate_cover_url(value)

    @field_validator("color")
    @classmethod
    def check_color(cls, value: str | None) -> str | None:
        return validate_hex_color(value)


class ClubBookUpdate(BaseModel):
    book_title: str = Field(min_length=1, max_length=180)
    book_author: str = Field(default="Autor desconhecido", max_length=180)
    book_cover_url: str | None = None
    book_pages: int = Field(ge=1, le=100000)
    reset_progress: bool = True

    @field_validator("book_title", "book_author")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Campo obrigatório")
        return cleaned

    @field_validator("book_cover_url")
    @classmethod
    def check_cover(cls, value: str | None) -> str | None:
        return validate_cover_url(value)


class ClubMemberUpdate(BaseModel):
    current_page: int | None = Field(default=None, ge=0, le=100000)
    color: str | None = None
    display_name: str | None = Field(default=None, min_length=1, max_length=60)
    avatar_url: str | None = None
    milestone_feelings: dict[str, list[str]] | None = None

    @field_validator("color")
    @classmethod
    def check_color(cls, value: str | None) -> str | None:
        return validate_hex_color(value)

    @field_validator("avatar_url")
    @classmethod
    def check_avatar(cls, value: str | None) -> str | None:
        return validate_cover_url(value)

    @field_validator("milestone_feelings")
    @classmethod
    def check_feelings(cls, value: dict[str, list[str]] | None) -> dict[str, list[str]] | None:
        if value is None:
            return None
        cleaned: dict[str, list[str]] = {}
        valid_keys = {str(m) for m in CLUB_MILESTONES}
        for key, feelings in value.items():
            if key not in valid_keys:
                continue
            unique = list(dict.fromkeys(f.strip().lower() for f in feelings if f.strip().lower() in ALLOWED_FEELINGS))
            cleaned[key] = unique[:3]
        return cleaned


class ClubNoteCreate(BaseModel):
    page: int = Field(ge=0, le=100000)
    content: str = Field(min_length=1, max_length=500)

    @field_validator("content")
    @classmethod
    def clean_content(cls, value: str) -> str:
        cleaned = validate_optional_text(value, 500)
        if not cleaned:
            raise ValueError("Escreva uma nota antes de enviar")
        return cleaned


class ClubUniverseUpdate(BaseModel):
    aesthetics: list[AestheticImage] = Field(default_factory=list, max_length=16)
    soundtrack: list[SoundtrackItem] = Field(default_factory=list, max_length=12)


class ClubMemberView(BaseModel):
    user_id: str
    display_name: str
    avatar_url: str | None = None
    color: str
    current_page: int = 0
    progress: float = 0
    marked_milestones: list[int] = Field(default_factory=list)
    milestone_feelings: dict[str, list[str]] = Field(default_factory=dict)
    joined_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ClubNoteView(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    author_name: str
    author_color: str
    page: int
    content: str | None = None
    locked: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ClubSummary(BaseModel):
    id: str
    name: str
    invite_code: str
    owner_id: str
    book_title: str
    book_author: str
    book_cover_url: str | None = None
    book_pages: int
    member_count: int
    member_colors: list[str] = Field(default_factory=list)
    my_progress: float = 0
    updated_at: datetime


class ClubDetail(BaseModel):
    id: str
    name: str
    invite_code: str
    owner_id: str
    book_title: str
    book_author: str
    book_cover_url: str | None = None
    book_pages: int
    members: list[ClubMemberView] = Field(default_factory=list)
    notes: list[ClubNoteView] = Field(default_factory=list)
    aesthetics: list[AestheticImage] = Field(default_factory=list)
    soundtrack: list[SoundtrackItem] = Field(default_factory=list)
    my_user_id: str
    my_current_page: int = 0
    my_progress: float = 0
    created_at: datetime
    updated_at: datetime
