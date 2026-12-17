import asyncio
import html
import logging
import os
import re
import unicodedata
from datetime import datetime, timezone
from itertools import zip_longest
from typing import Any
import uuid

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query

from clerk_auth import require_user
from lib.db import db
from models.books import (
    Book,
    BookCreate,
    BookReorderRequest,
    BookUniverse,
    BookUniverseUpdate,
    BookUpdate,
    CustomShelf,
    CustomShelfCreate,
    GoogleBookImport,
    GoogleBookResult,
    GoogleBooksSearchResponse,
    ProgressUpdate,
)

router = APIRouter(prefix="/books", tags=["books"])
GOOGLE_URL = "https://www.googleapis.com/books/v1/volumes"
OPEN_LIBRARY_URL = "https://openlibrary.org/search.json"
GOOGLE_BOOKS_COUNTRY = (os.environ.get("GOOGLE_BOOKS_COUNTRY") or "BR").strip().upper()[:2]
GOOGLE_BOOKS_LANG = "pt"
MIN_PREFERRED_RESULTS = 3
SEARCH_LIMIT = 8
VOLUME_FIELDS = "id,volumeInfo(title,authors,description,pageCount,categories,imageLinks,infoLink)"
LIST_FIELDS = f"items({VOLUME_FIELDS}),totalItems"
logger = logging.getLogger(__name__)
logging.getLogger("httpx").setLevel(logging.WARNING)


def clean_description(value: Any) -> str | None:
    if isinstance(value, dict):
        value = value.get("value")
    if not value:
        return None
    if not isinstance(value, str):
        return None
    return html.unescape(value.replace("<br>", "\n").replace("<br/>", "\n").replace("<br />", "\n"))


def ensure_https(url: str | None) -> str | None:
    if not url:
        return None
    cleaned = url.strip()
    if cleaned.lower().startswith("http://"):
        return f"https://{cleaned[7:]}"
    if cleaned.startswith("//"):
        return f"https:{cleaned}"
    return cleaned


def _normalize_text_key(value: str | None) -> str:
    if not value:
        return ""
    decomposed = unicodedata.normalize("NFKD", value)
    without_accents = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", " ", without_accents.lower()).strip()


def merge_and_interleave(
    google_items: list[GoogleBookResult],
    openlibrary_items: list[GoogleBookResult],
    limit: int = SEARCH_LIMIT,
) -> list[GoogleBookResult]:
    merged: list[GoogleBookResult] = []
    seen_by_key: dict[tuple[str, str], int] = {}
    seen_ids: set[tuple[str, str]] = set()

    for google_item, ol_item in zip_longest(google_items, openlibrary_items):
        for item in (google_item, ol_item):
            if item is None:
                continue

            normalized_cover = ensure_https(item.cover_url)
            if normalized_cover != item.cover_url:
                item = item.model_copy(update={"cover_url": normalized_cover})

            id_key = (item.provider, item.volume_id)
            if id_key in seen_ids:
                continue
            seen_ids.add(id_key)

            title_key = _normalize_text_key(item.title)
            author_key = _normalize_text_key(item.author)
            dedup_key = (title_key, author_key) if title_key else id_key

            if dedup_key in seen_by_key:
                existing_idx = seen_by_key[dedup_key]
                existing = merged[existing_idx]
                if not existing.cover_url and item.cover_url:
                    merged[existing_idx] = existing.model_copy(update={"cover_url": item.cover_url})
                continue

            seen_by_key[dedup_key] = len(merged)
            merged.append(item)

            if len(merged) >= limit:
                return merged

    return merged


def normalize_volume(volume: dict[str, Any]) -> GoogleBookResult:
    info = volume.get("volumeInfo", {})
    images = info.get("imageLinks", {})
    cover = images.get("thumbnail") or images.get("smallThumbnail")
    return GoogleBookResult(
        provider="google",
        volume_id=volume.get("id", str(uuid.uuid4())),
        title=info.get("title") or "Livro sem título",
        author=", ".join(info.get("authors", [])) or "Autor desconhecido",
        cover_url=ensure_https(cover),
        pages=info.get("pageCount") or 0,
        genre=(info.get("categories") or ["Ficção"])[0],
        description=clean_description(info.get("description")),
        info_link=info.get("infoLink"),
    )


def normalize_openlibrary(doc: dict[str, Any]) -> GoogleBookResult:
    cover_id = doc.get("cover_i")
    subjects = doc.get("subject") or []
    cover = f"https://covers.openlibrary.org/b/id/{cover_id}-M.jpg" if cover_id else None
    return GoogleBookResult(
        provider="openlibrary",
        volume_id=doc.get("key", str(uuid.uuid4())),
        title=doc.get("title") or "Livro sem título",
        author=", ".join(doc.get("author_name", [])) or "Autor desconhecido",
        cover_url=ensure_https(cover),
        pages=int(doc.get("number_of_pages_median") or 0),
        genre=subjects[0] if subjects else "Ficção",
        description=clean_description(doc.get("description")),
        info_link=f"https://openlibrary.org{doc['key']}" if doc.get("key") else None,
    )


async def google_request(path: str = "", params: dict[str, Any] | None = None) -> dict[str, Any] | None:
    request_params = dict(params or {})
    key = (os.environ.get("GOOGLE_BOOKS_API_KEY") or "").strip()
    if key:
        request_params["key"] = key
    request_params["country"] = GOOGLE_BOOKS_COUNTRY
    if path:
        request_params["fields"] = VOLUME_FIELDS
    else:
        request_params["maxResults"] = min(int(request_params.get("maxResults", SEARCH_LIMIT)), 20)
        request_params["fields"] = LIST_FIELDS
    try:
        async with httpx.AsyncClient(timeout=6) as client:
            response = await client.get(f"{GOOGLE_URL}{path}", params=request_params)
            logger.info("provider_request provider=google path=/books/v1/volumes%s lang=%s status=%s", "/{id}" if path else "", request_params.get("langRestrict", "any"), response.status_code)
            response.raise_for_status()
            return response.json()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("provider_failed provider=google error=%s", type(exc).__name__)
        raise


async def google_search(query: str) -> tuple[list[GoogleBookResult], int]:
    """Portuguese results first; top up with an unfiltered search when fewer than 3 come back."""
    base = {"q": query.strip(), "printType": "books"}
    preferred = await google_request(params={**base, "langRestrict": GOOGLE_BOOKS_LANG})
    items = [normalize_volume(item) for item in preferred.get("items", [])]
    total = int(preferred.get("totalItems") or len(items))
    if len(items) >= MIN_PREFERRED_RESULTS:
        return items, total
    try:
        extra = await google_request(params=base)
    except (httpx.HTTPError, ValueError):
        if items:
            return items, total
        raise
    seen = {item.volume_id for item in items}
    for volume in extra.get("items", []):
        result = normalize_volume(volume)
        if result.volume_id not in seen and len(items) < SEARCH_LIMIT:
            seen.add(result.volume_id)
            items.append(result)
    return items, max(total, int(extra.get("totalItems") or 0), len(items))


async def openlibrary_request(query: str) -> dict[str, Any]:
    params = {"q": query.strip(), "limit": 8, "fields": "key,title,author_name,cover_i,number_of_pages_median,subject,description"}
    headers = {"User-Agent": os.environ.get("OPENLIBRARY_USER_AGENT", "LuminaLivros/1.0")}
    async with httpx.AsyncClient(timeout=6, headers=headers) as client:
        response = await client.get(OPEN_LIBRARY_URL, params=params)
        logger.info("provider_request provider=openlibrary path=/search.json status=%s", response.status_code)
        response.raise_for_status()
        return response.json()


async def openlibrary_search(query: str) -> tuple[list[GoogleBookResult], int]:
    result = await openlibrary_request(query)
    items = [normalize_openlibrary(item) for item in result.get("docs", [])]
    total = int(result.get("numFound") or len(items))
    return items, total


def book_from_doc(doc: dict[str, Any]) -> Book:
    doc.pop("_id", None)
    if isinstance(doc.get("created_at"), datetime) and doc["created_at"].tzinfo is None:
        doc["created_at"] = doc["created_at"].replace(tzinfo=timezone.utc)
    if isinstance(doc.get("updated_at"), datetime) and doc["updated_at"].tzinfo is None:
        doc["updated_at"] = doc["updated_at"].replace(tzinfo=timezone.utc)
    return Book(**doc)


def shelf_from_doc(doc: dict[str, Any]) -> CustomShelf:
    doc.pop("_id", None)
    if isinstance(doc.get("created_at"), datetime) and doc["created_at"].tzinfo is None:
        doc["created_at"] = doc["created_at"].replace(tzinfo=timezone.utc)
    return CustomShelf(**doc)


def with_progress(data: dict[str, Any]) -> dict[str, Any]:
    pages = int(data.get("pages") or 0)
    page = min(int(data.get("current_page") or 0), pages) if pages else int(data.get("current_page") or 0)
    data["current_page"] = page
    data["progress"] = round((page / pages) * 100, 1) if pages else 0
    if pages and page >= pages:
        data["status"] = "finished"
    elif page > 0 and data.get("status") == "unread":
        data["status"] = "reading"
    return data


@router.get("/search", response_model=GoogleBooksSearchResponse)
async def search_google_books(q: str = Query(min_length=2, max_length=120), user: dict = Depends(require_user)):
    google_result, ol_result = await asyncio.gather(
        google_search(q),
        openlibrary_search(q),
        return_exceptions=True,
    )

    google_items: list[GoogleBookResult] = []
    google_total = 0
    google_ok = False
    if isinstance(google_result, BaseException):
        if not isinstance(google_result, Exception):
            raise google_result
        if not isinstance(google_result, (httpx.HTTPError, ValueError)):
            logger.warning("provider_failed provider=google error=%s", type(google_result).__name__)
    else:
        google_items, google_total = google_result
        google_ok = True

    ol_items: list[GoogleBookResult] = []
    ol_total = 0
    ol_ok = False
    if isinstance(ol_result, BaseException):
        if not isinstance(ol_result, Exception):
            raise ol_result
        logger.warning("provider_failed provider=openlibrary error=%s", type(ol_result).__name__)
    else:
        ol_items, ol_total = ol_result
        ol_ok = True

    if not google_ok and not ol_ok:
        rows = await db.books.find({"user_id": user["user_id"]}, {"_id": 0}).sort("updated_at", -1).limit(8).to_list(8)
        saved_items = [
            GoogleBookResult(
                provider="saved",
                volume_id=row["id"],
                title=row["title"],
                author=row["author"],
                cover_url=ensure_https(row.get("cover_url")),
                pages=row.get("pages", 0),
                genre=row.get("genre", "Ficção"),
            )
            for row in rows
        ]
        return GoogleBooksSearchResponse(items=saved_items, total_items=len(saved_items), provider="saved", fallback=True)

    items = merge_and_interleave(google_items, ol_items, limit=SEARCH_LIMIT)
    total_items = max(google_total + ol_total, len(items))

    if google_ok:
        provider = "google"
        fallback = False
    else:
        provider = "openlibrary"
        fallback = True

    return GoogleBooksSearchResponse(items=items, total_items=total_items, provider=provider, fallback=fallback)


@router.post("/import", response_model=Book)
async def import_google_book(payload: GoogleBookImport, user: dict = Depends(require_user)):
    found: GoogleBookResult
    if payload.provider == "openlibrary":
        found = GoogleBookResult(
            provider="openlibrary",
            volume_id=payload.volume_id,
            title=payload.title or "Livro sem título",
            author=payload.author or "Autor desconhecido",
            cover_url=ensure_https(payload.cover_url),
            pages=payload.pages,
            genre=payload.genre,
        )
    else:
        try:
            result = await google_request(f"/{payload.volume_id}")
            found = normalize_volume(result)
        except (httpx.HTTPError, ValueError):
            if not payload.title:
                cached = await db.books.find_one({"id": payload.volume_id, "user_id": user["user_id"]}, {"_id": 0})
                if not cached:
                    raise HTTPException(status_code=503, detail="Os provedores de livros estão temporariamente indisponíveis")
                return book_from_doc(cached)
            found = GoogleBookResult(
                provider="google",
                volume_id=payload.volume_id,
                title=payload.title,
                author=payload.author or "Autor desconhecido",
                cover_url=ensure_https(payload.cover_url),
                pages=payload.pages,
                genre=payload.genre,
            )
    now = datetime.now(timezone.utc)
    data = with_progress({"title": found.title, "author": found.author, "cover_url": found.cover_url, "pages": found.pages, "genre": found.genre, "status": payload.status, "current_page": 0})
    book = Book(id=str(uuid.uuid4()), user_id=user["user_id"], created_at=now, updated_at=now, **data)
    await db.books.insert_one(book.model_dump())
    return book


@router.get("/shelves", response_model=list[CustomShelf])
async def list_custom_shelves(user: dict = Depends(require_user)):
    rows = await db.custom_shelves.find({"user_id": user["user_id"]}, {"_id": 0}).sort([("order", 1), ("created_at", 1)]).to_list(100)
    return [shelf_from_doc(row) for row in rows]


@router.post("/shelves", response_model=CustomShelf)
async def create_custom_shelf(payload: CustomShelfCreate, user: dict = Depends(require_user)):
    existing_rows = await db.custom_shelves.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(100)
    target_key = _normalize_text_key(payload.name)
    for row in existing_rows:
        if _normalize_text_key(row.get("name")) == target_key:
            raise HTTPException(status_code=400, detail="Já existe uma prateleira com esse nome")
    if len(existing_rows) >= 30:
        raise HTTPException(status_code=400, detail="Limite de 30 prateleiras personalizadas atingido")

    shelf = CustomShelf(
        id=str(uuid.uuid4()),
        user_id=user["user_id"],
        name=payload.name,
        order=len(existing_rows),
        created_at=datetime.now(timezone.utc),
    )
    await db.custom_shelves.insert_one(shelf.model_dump())
    return shelf


@router.delete("/shelves/{shelf_id}", status_code=204)
async def delete_custom_shelf(shelf_id: str, user: dict = Depends(require_user)):
    existing = await db.custom_shelves.find_one({"id": shelf_id, "user_id": user["user_id"]}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Prateleira não encontrada")
    await db.custom_shelves.delete_one({"id": shelf_id, "user_id": user["user_id"]})
    await db.books.update_many(
        {"user_id": user["user_id"], "shelf": existing["name"]},
        {"$set": {"shelf": None, "updated_at": datetime.now(timezone.utc)}},
    )


@router.patch("/reorder", status_code=204)
async def reorder_books(payload: BookReorderRequest, user: dict = Depends(require_user)):
    now = datetime.now(timezone.utc)
    user_id = user["user_id"]
    for item in payload.items:
        updates = item.model_dump(exclude={"book_id"}, exclude_unset=True)
        if not updates:
            continue
        updates["updated_at"] = now
        await db.books.update_one(
            {"id": item.book_id, "user_id": user_id},
            {"$set": updates},
        )


@router.get("", response_model=list[Book])
async def list_books(status: str | None = Query(default=None), user: dict = Depends(require_user)):
    query: dict[str, Any] = {"user_id": user["user_id"]}
    if status in {"unread", "reading", "finished"}:
        query["status"] = status
    rows = await db.books.find(query, {"_id": 0}).sort("updated_at", -1).to_list(500)
    return [book_from_doc(row) for row in rows]


@router.post("", response_model=Book)
async def create_book(payload: BookCreate, user: dict = Depends(require_user)):
    now = datetime.now(timezone.utc)
    data = with_progress(payload.model_dump())
    if data.get("status") == "finished" and not data.get("reading_year"):
        data["reading_year"] = now.year
    book = Book(id=str(uuid.uuid4()), user_id=user["user_id"], created_at=now, updated_at=now, **data)
    await db.books.insert_one(book.model_dump())
    return book


@router.get("/{book_id}", response_model=Book)
async def get_book(book_id: str, user: dict = Depends(require_user)):
    existing = await db.books.find_one({"id": book_id, "user_id": user["user_id"]}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Livro não encontrado")
    return book_from_doc(existing)


@router.get("/{book_id}/universe", response_model=BookUniverse)
async def get_book_universe(book_id: str, user: dict = Depends(require_user)):
    existing_book = await db.books.find_one({"id": book_id, "user_id": user["user_id"]}, {"_id": 0, "id": 1})
    if not existing_book:
        raise HTTPException(status_code=404, detail="Livro não encontrado")
    doc = await db.book_universes.find_one({"book_id": book_id, "user_id": user["user_id"]}, {"_id": 0})
    if not doc:
        return BookUniverse(book_id=book_id, user_id=user["user_id"])
    if isinstance(doc.get("updated_at"), datetime) and doc["updated_at"].tzinfo is None:
        doc["updated_at"] = doc["updated_at"].replace(tzinfo=timezone.utc)
    return BookUniverse(**doc)


@router.put("/{book_id}/universe", response_model=BookUniverse)
async def update_book_universe(book_id: str, payload: BookUniverseUpdate, user: dict = Depends(require_user)):
    existing_book = await db.books.find_one({"id": book_id, "user_id": user["user_id"]}, {"_id": 0, "id": 1})
    if not existing_book:
        raise HTTPException(status_code=404, detail="Livro não encontrado")
    universe = BookUniverse(
        book_id=book_id,
        user_id=user["user_id"],
        aesthetics=payload.aesthetics,
        soundtrack=payload.soundtrack,
        vibe_notes=payload.vibe_notes,
        updated_at=datetime.now(timezone.utc),
    )
    await db.book_universes.replace_one(
        {"book_id": book_id, "user_id": user["user_id"]},
        universe.model_dump(),
        upsert=True,
    )
    return universe


@router.patch("/{book_id}", response_model=Book)
async def update_book(book_id: str, payload: BookUpdate, user: dict = Depends(require_user)):
    existing = await db.books.find_one({"id": book_id, "user_id": user["user_id"]}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Livro não encontrado")
    incoming = payload.model_dump(exclude_unset=True)
    now = datetime.now(timezone.utc)
    data = {**existing, **incoming, "updated_at": now}
    data = with_progress(data)
    if (
        existing.get("status") != "finished"
        and data.get("status") == "finished"
        and "reading_year" not in incoming
        and not existing.get("reading_year")
    ):
        data["reading_year"] = now.year
    await db.books.replace_one({"id": book_id, "user_id": user["user_id"]}, data)
    return book_from_doc(data)


@router.post("/{book_id}/progress", response_model=Book)
async def update_progress(book_id: str, payload: ProgressUpdate, user: dict = Depends(require_user)):
    return await update_book(book_id, BookUpdate(current_page=payload.current_page), user)


@router.delete("/{book_id}", status_code=204)
async def delete_book(book_id: str, user: dict = Depends(require_user)):
    result = await db.books.delete_one({"id": book_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Livro não encontrado")
    await db.quotes.delete_many({"book_id": book_id, "user_id": user["user_id"]})
    await db.book_universes.delete_many({"book_id": book_id, "user_id": user["user_id"]})
