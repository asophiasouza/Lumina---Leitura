from fastapi import APIRouter, Depends, HTTPException

from clerk_auth import require_user
from lib.db import db
from models.challenges import (
    LEVEL_THRESHOLDS,
    ChallengeBook,
    ChallengeOverview,
    ChallengeTheme,
    ChallengeThemeCreate,
    CustomTheme,
    FeaturedUpdate,
)

router = APIRouter(prefix="/challenges", tags=["challenges"])

# Built-in themes. Ids are stored on books (`challenge_tags`), so never rename an id.
FIXED_THEMES = [
    ("latino-americana", "Literatura Latino-Americana", "#E05A47"),
    ("autores-negros", "Autores Negros", "#B45309"),
    ("escrito-por-mulheres", "Escrito por Mulheres", "#DB2777"),
    ("lgbtqia", "Leituras LGBTQIA+", "#7C3AED"),
    ("romances", "Romances", "#E11D48"),
    ("distopias", "Distopias", "#475569"),
    ("ficcao-cientifica-fantasia", "Ficção Científica & Fantasia", "#0D9488"),
    ("terror-suspense", "Terror & Suspense", "#4C1D95"),
    ("classicos", "Clássicos", "#A16207"),
    ("nao-ficcao", "Não-Ficção", "#2563EB"),
]
DEFAULT_FEATURED = FIXED_THEMES[0][0]


def level_for(completed: int) -> tuple[int, int, int | None]:
    level = sum(1 for threshold in LEVEL_THRESHOLDS if completed >= threshold)
    floor = LEVEL_THRESHOLDS[level - 1] if level else 0
    nxt = LEVEL_THRESHOLDS[level] if level < len(LEVEL_THRESHOLDS) else None
    return level, floor, nxt


async def all_themes(user_id: str) -> list[tuple[str, str, str, bool]]:
    custom = await db.challenge_themes.find({"user_id": user_id}, {"_id": 0}).sort("created_at", 1).to_list(100)
    return [(tid, name, accent, False) for tid, name, accent in FIXED_THEMES] + [(c["id"], c["name"], c["accent"], True) for c in custom]


async def build_overview(user_id: str) -> ChallengeOverview:
    themes = await all_themes(user_id)
    # Cumulative: every finished book ever, no monthly reset.
    finished = await db.books.find(
        {"user_id": user_id, "status": "finished", "challenge_tags.0": {"$exists": True}},
        {"_id": 0, "id": 1, "title": 1, "challenge_tags": 1},
    ).sort("updated_at", -1).to_list(2000)
    by_theme: dict[str, list[ChallengeBook]] = {}
    for book in finished:
        for tag in set(book.get("challenge_tags") or []):
            by_theme.setdefault(tag, []).append(ChallengeBook(id=book["id"], title=book["title"]))
    result = []
    for tid, name, accent, custom in themes:
        books = by_theme.get(tid, [])
        level, floor, nxt = level_for(len(books))
        result.append(ChallengeTheme(id=tid, name=name, accent=accent, custom=custom, completed=len(books), level=level, level_floor=floor, next_target=nxt, books=books[:20]))
    prefs = await db.challenge_prefs.find_one({"user_id": user_id}, {"_id": 0})
    ids = {t.id for t in result}
    featured = prefs.get("featured_id") if prefs and prefs.get("featured_id") in ids else DEFAULT_FEATURED
    return ChallengeOverview(levels=LEVEL_THRESHOLDS, featured_id=featured, themes=result)


@router.get("", response_model=ChallengeOverview)
async def get_challenges(user: dict = Depends(require_user)):
    return await build_overview(user["user_id"])


@router.patch("/featured", response_model=ChallengeOverview)
async def set_featured(payload: FeaturedUpdate, user: dict = Depends(require_user)):
    if payload.theme_id not in {t[0] for t in await all_themes(user["user_id"])}:
        raise HTTPException(status_code=404, detail="Tema não encontrado")
    await db.challenge_prefs.update_one({"user_id": user["user_id"]}, {"$set": {"featured_id": payload.theme_id}}, upsert=True)
    return await build_overview(user["user_id"])


@router.post("/themes", response_model=ChallengeOverview)
async def create_theme(payload: ChallengeThemeCreate, user: dict = Depends(require_user)):
    name = payload.name.strip()
    existing = {t[1].casefold() for t in await all_themes(user["user_id"])}
    if name.casefold() in existing:
        raise HTTPException(status_code=409, detail="Já existe um tema com esse nome")
    theme = CustomTheme(user_id=user["user_id"], name=name, accent=payload.accent)
    await db.challenge_themes.insert_one(theme.model_dump())
    return await build_overview(user["user_id"])


@router.delete("/themes/{theme_id}", response_model=ChallengeOverview)
async def delete_theme(theme_id: str, user: dict = Depends(require_user)):
    # Explicit user action on their own custom theme only; built-in themes are not deletable.
    result = await db.challenge_themes.delete_one({"id": theme_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Tema não encontrado")
    await db.books.update_many({"user_id": user["user_id"]}, {"$pull": {"challenge_tags": theme_id}})
    return await build_overview(user["user_id"])
