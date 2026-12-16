from datetime import datetime, timezone
import secrets
from typing import Any
import uuid

from fastapi import APIRouter, Depends, HTTPException

from clerk_auth import require_user
from lib.db import db
from models.clubs import (
    CLUB_MILESTONES,
    READER_COLORS,
    ClubBookUpdate,
    ClubCreate,
    ClubDetail,
    ClubJoin,
    ClubMemberUpdate,
    ClubMemberView,
    ClubNoteCreate,
    ClubNoteView,
    ClubSummary,
    ClubUniverseUpdate,
)

router = APIRouter(prefix="/clubs", tags=["clubs"])
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _utc(value: Any) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    return datetime.now(timezone.utc)


def _calc_progress(current_page: int, book_pages: int) -> tuple[int, float]:
    pages = max(1, int(book_pages or 1))
    clamped = max(0, min(int(current_page or 0), pages))
    progress = round((clamped / pages) * 100, 1)
    return clamped, progress


def _pick_reader_color(members: list[dict[str, Any]], preferred: str | None = None) -> str:
    if preferred:
        return preferred
    used = {m.get("color", "").upper() for m in members}
    for color in READER_COLORS:
        if color.upper() not in used:
            return color
    return READER_COLORS[len(members) % len(READER_COLORS)]


async def _generate_invite_code() -> str:
    for _ in range(10):
        suffix = "".join(secrets.choice(CODE_ALPHABET) for _ in range(5))
        code = f"LUMINA-{suffix}"
        exists = await db.clubs.find_one({"invite_code": code}, {"_id": 1})
        if not exists:
            return code
    return f"LUMINA-{uuid.uuid4().hex[:6].upper()}"


def _serialize_detail(doc: dict[str, Any], user_id: str) -> ClubDetail:
    members_raw = doc.get("members") or []
    me = next((m for m in members_raw if m.get("user_id") == user_id), None)
    if not me:
        raise HTTPException(status_code=403, detail="Você não participa deste clube")

    book_pages = max(1, int(doc.get("book_pages") or 1))
    my_page, my_progress = _calc_progress(me.get("current_page", 0), book_pages)

    members_view: list[ClubMemberView] = []
    color_by_user: dict[str, str] = {}
    name_by_user: dict[str, str] = {}

    for m in members_raw:
        m_page, m_progress = _calc_progress(m.get("current_page", 0), book_pages)
        raw_feelings: dict[str, list[str]] = m.get("milestone_feelings") or {}
        marked = sorted(int(k) for k, v in raw_feelings.items() if v and k.isdigit())

        # Spoiler-proof: só revela os sentimentos dos amigos em marcos que o leitor atual já alcançou
        visible_feelings: dict[str, list[str]] = {}
        is_self = m.get("user_id") == user_id
        for key, feelings in raw_feelings.items():
            if not feelings or not key.isdigit():
                continue
            milestone = int(key)
            if is_self or my_progress >= milestone:
                visible_feelings[key] = feelings

        color_by_user[m["user_id"]] = m.get("color") or READER_COLORS[0]
        name_by_user[m["user_id"]] = m.get("display_name") or "Leitor"

        members_view.append(
            ClubMemberView(
                user_id=m["user_id"],
                display_name=m.get("display_name") or "Leitor",
                avatar_url=m.get("avatar_url"),
                color=m.get("color") or READER_COLORS[0],
                current_page=m_page,
                progress=m_progress,
                marked_milestones=marked,
                milestone_feelings=visible_feelings,
                joined_at=_utc(m.get("joined_at")),
                updated_at=_utc(m.get("updated_at")),
            )
        )

    members_view.sort(key=lambda item: (item.user_id != user_id, -item.progress, item.display_name.lower()))

    notes_view: list[ClubNoteView] = []
    for n in doc.get("notes") or []:
        note_page = int(n.get("page") or 0)
        is_locked = n.get("user_id") != user_id and note_page > my_page
        notes_view.append(
            ClubNoteView(
                id=n["id"],
                user_id=n["user_id"],
                author_name=name_by_user.get(n["user_id"], n.get("author_name") or "Leitor"),
                author_color=color_by_user.get(n["user_id"], n.get("author_color") or READER_COLORS[0]),
                page=note_page,
                content=None if is_locked else n.get("content"),
                locked=is_locked,
                created_at=_utc(n.get("created_at")),
            )
        )

    notes_view.sort(key=lambda item: (item.page, item.created_at), reverse=True)

    return ClubDetail(
        id=doc["id"],
        name=doc["name"],
        invite_code=doc["invite_code"],
        owner_id=doc["owner_id"],
        book_title=doc["book_title"],
        book_author=doc.get("book_author") or "Autor desconhecido",
        book_cover_url=doc.get("book_cover_url"),
        book_pages=book_pages,
        members=members_view,
        notes=notes_view,
        aesthetics=doc.get("aesthetics") or [],
        soundtrack=doc.get("soundtrack") or [],
        my_user_id=user_id,
        my_current_page=my_page,
        my_progress=my_progress,
        created_at=_utc(doc.get("created_at")),
        updated_at=_utc(doc.get("updated_at")),
    )


@router.get("", response_model=list[ClubSummary])
async def list_clubs(user: dict = Depends(require_user)):
    user_id = user["user_id"]
    rows = await db.clubs.find({"members.user_id": user_id}, {"_id": 0}).sort("updated_at", -1).to_list(50)
    summaries: list[ClubSummary] = []
    for row in rows:
        members = row.get("members") or []
        me = next((m for m in members if m.get("user_id") == user_id), None)
        book_pages = max(1, int(row.get("book_pages") or 1))
        _, my_progress = _calc_progress(me.get("current_page", 0) if me else 0, book_pages)
        summaries.append(
            ClubSummary(
                id=row["id"],
                name=row["name"],
                invite_code=row["invite_code"],
                owner_id=row["owner_id"],
                book_title=row["book_title"],
                book_author=row.get("book_author") or "Autor desconhecido",
                book_cover_url=row.get("book_cover_url"),
                book_pages=book_pages,
                member_count=len(members),
                member_colors=[m.get("color") or READER_COLORS[0] for m in members[:8]],
                my_progress=my_progress,
                updated_at=_utc(row.get("updated_at")),
            )
        )
    return summaries


@router.post("", response_model=ClubDetail)
async def create_club(payload: ClubCreate, user: dict = Depends(require_user)):
    now = datetime.now(timezone.utc)
    invite_code = await _generate_invite_code()
    member = {
        "user_id": user["user_id"],
        "display_name": payload.display_name,
        "avatar_url": payload.avatar_url,
        "color": _pick_reader_color([], payload.color),
        "current_page": 0,
        "milestone_feelings": {},
        "joined_at": now,
        "updated_at": now,
    }
    doc = {
        "id": str(uuid.uuid4()),
        "name": payload.name,
        "invite_code": invite_code,
        "owner_id": user["user_id"],
        "book_title": payload.book_title,
        "book_author": payload.book_author,
        "book_cover_url": payload.book_cover_url,
        "book_pages": payload.book_pages,
        "members": [member],
        "notes": [],
        "aesthetics": [],
        "soundtrack": [],
        "created_at": now,
        "updated_at": now,
    }
    await db.clubs.insert_one(doc)
    return _serialize_detail(doc, user["user_id"])


@router.post("/join", response_model=ClubDetail)
async def join_club(payload: ClubJoin, user: dict = Depends(require_user)):
    doc = await db.clubs.find_one({"invite_code": payload.invite_code}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Código de convite não encontrado")

    user_id = user["user_id"]
    members = list(doc.get("members") or [])
    if any(m.get("user_id") == user_id for m in members):
        return _serialize_detail(doc, user_id)

    if len(members) >= 24:
        raise HTTPException(status_code=400, detail="Este clube atingiu o limite de leitores")

    now = datetime.now(timezone.utc)
    members.append(
        {
            "user_id": user_id,
            "display_name": payload.display_name,
            "avatar_url": payload.avatar_url,
            "color": _pick_reader_color(members, payload.color),
            "current_page": 0,
            "milestone_feelings": {},
            "joined_at": now,
            "updated_at": now,
        }
    )
    doc["members"] = members
    doc["updated_at"] = now
    await db.clubs.replace_one({"id": doc["id"]}, doc)
    return _serialize_detail(doc, user_id)


@router.get("/{club_id}", response_model=ClubDetail)
async def get_club(club_id: str, user: dict = Depends(require_user)):
    doc = await db.clubs.find_one({"id": club_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Clube não encontrado")
    return _serialize_detail(doc, user["user_id"])


@router.patch("/{club_id}/me", response_model=ClubDetail)
async def update_my_club_state(club_id: str, payload: ClubMemberUpdate, user: dict = Depends(require_user)):
    doc = await db.clubs.find_one({"id": club_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Clube não encontrado")

    user_id = user["user_id"]
    members = list(doc.get("members") or [])
    idx = next((i for i, m in enumerate(members) if m.get("user_id") == user_id), None)
    if idx is None:
        raise HTTPException(status_code=403, detail="Você não participa deste clube")

    now = datetime.now(timezone.utc)
    me = dict(members[idx])
    book_pages = max(1, int(doc.get("book_pages") or 1))

    if payload.current_page is not None:
        me["current_page"], _ = _calc_progress(payload.current_page, book_pages)
    if payload.color is not None:
        me["color"] = payload.color
    if payload.display_name is not None:
        me["display_name"] = payload.display_name.strip() or me.get("display_name") or "Leitor"
    if payload.avatar_url is not None:
        me["avatar_url"] = payload.avatar_url

    _, current_progress = _calc_progress(me.get("current_page", 0), book_pages)

    if payload.milestone_feelings is not None:
        existing_feelings = dict(me.get("milestone_feelings") or {})
        for key, feelings in payload.milestone_feelings.items():
            milestone = int(key)
            if milestone in CLUB_MILESTONES and current_progress >= milestone:
                if feelings:
                    existing_feelings[key] = feelings
                else:
                    existing_feelings.pop(key, None)
        me["milestone_feelings"] = existing_feelings

    me["updated_at"] = now
    members[idx] = me
    doc["members"] = members
    doc["updated_at"] = now

    await db.clubs.replace_one({"id": club_id}, doc)
    return _serialize_detail(doc, user_id)


@router.post("/{club_id}/notes", response_model=ClubDetail)
async def add_club_note(club_id: str, payload: ClubNoteCreate, user: dict = Depends(require_user)):
    doc = await db.clubs.find_one({"id": club_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Clube não encontrado")

    user_id = user["user_id"]
    me = next((m for m in (doc.get("members") or []) if m.get("user_id") == user_id), None)
    if not me:
        raise HTTPException(status_code=403, detail="Você não participa deste clube")

    book_pages = max(1, int(doc.get("book_pages") or 1))
    note_page = min(payload.page, book_pages)
    now = datetime.now(timezone.utc)

    notes = list(doc.get("notes") or [])
    notes.append(
        {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "author_name": me.get("display_name") or "Leitor",
            "author_color": me.get("color") or READER_COLORS[0],
            "page": note_page,
            "content": payload.content,
            "created_at": now,
        }
    )
    doc["notes"] = notes[-150:]
    doc["updated_at"] = now
    await db.clubs.replace_one({"id": club_id}, doc)
    return _serialize_detail(doc, user_id)


@router.delete("/{club_id}/notes/{note_id}", response_model=ClubDetail)
async def delete_club_note(club_id: str, note_id: str, user: dict = Depends(require_user)):
    doc = await db.clubs.find_one({"id": club_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Clube não encontrado")

    user_id = user["user_id"]
    notes = list(doc.get("notes") or [])
    target = next((n for n in notes if n.get("id") == note_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Nota não encontrada")
    if target.get("user_id") != user_id and doc.get("owner_id") != user_id:
        raise HTTPException(status_code=403, detail="Você só pode apagar suas próprias notas")

    doc["notes"] = [n for n in notes if n.get("id") != note_id]
    doc["updated_at"] = datetime.now(timezone.utc)
    await db.clubs.replace_one({"id": club_id}, doc)
    return _serialize_detail(doc, user_id)


@router.put("/{club_id}/universe", response_model=ClubDetail)
async def update_club_universe(club_id: str, payload: ClubUniverseUpdate, user: dict = Depends(require_user)):
    doc = await db.clubs.find_one({"id": club_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Clube não encontrado")

    user_id = user["user_id"]
    if not any(m.get("user_id") == user_id for m in (doc.get("members") or [])):
        raise HTTPException(status_code=403, detail="Você não participa deste clube")

    doc["aesthetics"] = [item.model_dump() for item in payload.aesthetics]
    doc["soundtrack"] = [item.model_dump() for item in payload.soundtrack]
    doc["updated_at"] = datetime.now(timezone.utc)
    await db.clubs.replace_one({"id": club_id}, doc)
    return _serialize_detail(doc, user_id)


@router.patch("/{club_id}/book", response_model=ClubDetail)
async def change_club_book(club_id: str, payload: ClubBookUpdate, user: dict = Depends(require_user)):
    doc = await db.clubs.find_one({"id": club_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Clube não encontrado")
    if doc.get("owner_id") != user["user_id"]:
        raise HTTPException(status_code=403, detail="Apenas quem criou o clube pode trocar o livro do mês")

    now = datetime.now(timezone.utc)
    doc["book_title"] = payload.book_title
    doc["book_author"] = payload.book_author
    doc["book_cover_url"] = payload.book_cover_url
    doc["book_pages"] = payload.book_pages
    if payload.reset_progress:
        for m in doc.get("members") or []:
            m["current_page"] = 0
            m["milestone_feelings"] = {}
            m["updated_at"] = now
        doc["notes"] = []
        doc["aesthetics"] = []
        doc["soundtrack"] = []
    doc["updated_at"] = now
    await db.clubs.replace_one({"id": club_id}, doc)
    return _serialize_detail(doc, user["user_id"])


@router.post("/{club_id}/leave", status_code=204)
async def leave_club(club_id: str, user: dict = Depends(require_user)):
    doc = await db.clubs.find_one({"id": club_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Clube não encontrado")

    user_id = user["user_id"]
    members = [m for m in (doc.get("members") or []) if m.get("user_id") != user_id]
    if not members:
        await db.clubs.delete_one({"id": club_id})
        return

    doc["members"] = members
    if doc.get("owner_id") == user_id:
        doc["owner_id"] = members[0]["user_id"]
    doc["updated_at"] = datetime.now(timezone.utc)
    await db.clubs.replace_one({"id": club_id}, doc)
