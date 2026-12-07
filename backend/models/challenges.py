from datetime import datetime, timezone
import uuid
from pydantic import BaseModel, Field

# Cumulative ladder: completed books (all-time) needed for each level.
LEVEL_THRESHOLDS = [1, 3, 7, 12, 20]


class ChallengeThemeCreate(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    accent: str = Field(default="#6C3CE9", max_length=20)


class FeaturedUpdate(BaseModel):
    theme_id: str = Field(min_length=1, max_length=80)


class ChallengeBook(BaseModel):
    id: str
    title: str


class ChallengeTheme(BaseModel):
    id: str
    name: str
    accent: str
    custom: bool = False
    completed: int = 0
    level: int = 0
    next_target: int | None = None  # None once the top level is reached
    level_floor: int = 0  # books needed for the current level (0 at level 0)
    books: list[ChallengeBook] = Field(default_factory=list)


class ChallengeOverview(BaseModel):
    levels: list[int]
    featured_id: str
    themes: list[ChallengeTheme]


class CustomTheme(BaseModel):
    id: str = Field(default_factory=lambda: f"custom-{uuid.uuid4()}")
    user_id: str
    name: str
    accent: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
