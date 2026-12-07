import html
import os
from datetime import datetime, timezone
from typing import Any
import uuid

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query

from clerk_auth import require_user
from lib.db import db
from models.books import Book, BookCreate, BookUpdate, GoogleBookImport, GoogleBookResult, GoogleBooksSearchResponse, ProgressUpdate

router = APIRouter(prefix="/books", tags=["books"])
GOOGLE_URL = "https://www.googleapis.com/books/v1/volumes"


def clean_description(value: str | None) -> str | None:
    if not value:
        return None
    return html.unescape(value.replace("<br>", "\n").replace("<br/>", "\n").replace("<br />", "\n"))


def normalize_volume(volume: dict[str, Any]) -> GoogleBookResult:
    info = volume.get("volumeInfo", {})
    images = info.get("imageLinks", {})
    cover = images.get("thumbnail") or images.get("smallThumbnail")
    return GoogleBookResult(
        volume_id=volume.get("id", str(uuid.uuid4())),
        title=info.get("title") or "Livro sem título",
        author=", ".join(info.get("authors", [])) or "Autor desconhecido",
        cover_url=cover.replace("http:", "https:") if cover else None,
        pages=info.get("pageCount") or 0,
        genre=(info.get("categories") or ["Ficção"])[0],
        description=clean_description(info.get("description")),
        info_link=info.get("infoLink"),
    )


async def google_request(path: str = "", params: dict[str, Any] | None = None) -> dict[str, Any] | None:
    request_params = params or {}
    key = os.environ.get("GOOGLE_BOOKS_API_KEY")
    if key:
        request_params["key"] = key
    request_params["maxResults"] = min(int(request_params.get("maxResults", 8)), 20)
    request_params["fields"] = "items(id,volumeInfo(title,authors,description,pageCount,categories,imageLinks,infoLink)),totalItems"
    try:
        async with httpx.AsyncClient(timeout=6) as client:
            response = await client.get(f"{GOOGLE_URL}{path}", params=request_params)
            response.raise_for_status()
            return response.json()
    except (httpx.HTTPError, ValueError):
        return None


def book_from_doc(doc: dict[str, Any]) -> Book:
    doc.pop("_id", None)
    if isinstance(doc.get("created_at"), datetime) and doc["created_at"].tzinfo is None:
        doc["created_at"] = doc["created_at"].replace(tzinfo=timezone.utc)
    if isinstance(doc.get("updated_at"), datetime) and doc["updated_at"].tzinfo is None:
        doc["updated_at"] = doc["updated_at"].replace(tzinfo=timezone.utc)
    return Book(**doc)


def with_progress(data: dict[str, Any]) -> dict[str, Any]:
    pages = int(data.get("pages") or 0)
    page = min(int(data.get("current_page") or 0), pages) if pages else int(data.get("current_page") or 0)
    data["current_page"] = page
    data["progress"] = round((page / pages) * 100, 1) if pages else 0
    if pages and page >= pages:
        data["status"] = "finished"
    return data


@router.get("/search", response_model=GoogleBooksSearchResponse)
async def search_google_books(q: str = Query(min_length=2, max_length=120), user: dict = Depends(require_user)):
    result = await google_request(params={"q": q.strip(), "printType": "books"})
    if result is None:
        rows = await db.books.find({"user_id": user["user_id"]}, {"_id": 0}).sort("updated_at", -1).limit(8).to_list(8)
        return GoogleBooksSearchResponse(items=[GoogleBookResult(volume_id=row["id"], title=row["title"], author=row["author"], cover_url=row.get("cover_url"), pages=row.get("pages", 0), genre=row.get("genre", "Ficção")) for row in rows], total_items=len(rows), fallback=True)
    items = [normalize_volume(item) for item in result.get("items", [])]
    return GoogleBooksSearchResponse(items=items, total_items=result.get("totalItems", len(items)))


@router.post("/import", response_model=Book)
async def import_google_book(payload: GoogleBookImport, user: dict = Depends(require_user)):
    result = await google_request(f"/{payload.volume_id}")
    if result is None:
        cached = await db.books.find_one({"id": payload.volume_id, "user_id": user["user_id"]}, {"_id": 0})
        if not cached:
            raise HTTPException(status_code=503, detail="A busca de livros está temporariamente indisponível")
        return book_from_doc(cached)
    found = normalize_volume(result)
    now = datetime.now(timezone.utc)
    data = with_progress({"title": found.title, "author": found.author, "cover_url": found.cover_url, "pages": found.pages, "genre": found.genre, "status": payload.status, "current_page": 0})
    book = Book(id=str(uuid.uuid4()), user_id=user["user_id"], created_at=now, updated_at=now, **data)
    await db.books.insert_one(book.model_dump())
    return book


@router.get("", response_model=list[Book])
async def list_books(status: str | None = Query(default=None), user: dict = Depends(require_user)):
    query: dict[str, Any] = {"user_id": user["user_id"]}
    if status in {"unread", "reading", "finished"}:
        query["status"] = status
    rows = await db.books.find(query, {"_id": 0}).sort("updated_at", -1).to_list(200)
    return [book_from_doc(row) for row in rows]


@router.post("", response_model=Book)
async def create_book(payload: BookCreate, user: dict = Depends(require_user)):
    now = datetime.now(timezone.utc)
    data = with_progress(payload.model_dump())
    book = Book(id=str(uuid.uuid4()), user_id=user["user_id"], created_at=now, updated_at=now, **data)
    await db.books.insert_one(book.model_dump())
    return book


@router.patch("/{book_id}", response_model=Book)
async def update_book(book_id: str, payload: BookUpdate, user: dict = Depends(require_user)):
    existing = await db.books.find_one({"id": book_id, "user_id": user["user_id"]}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Livro não encontrado")
    data = {**existing, **payload.model_dump(exclude_unset=True), "updated_at": datetime.now(timezone.utc)}
    data = with_progress(data)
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