from datetime import datetime, timezone
import uuid
from fastapi import APIRouter, Depends, HTTPException

from clerk_auth import require_user
from lib.db import db
from models.quotes import Quote, QuoteCreate, QuoteUpdate

router = APIRouter(prefix="/quotes", tags=["quotes"])


def quote_from_doc(doc: dict) -> Quote:
    doc.pop("_id", None)
    if isinstance(doc.get("created_at"), datetime) and doc["created_at"].tzinfo is None:
        doc["created_at"] = doc["created_at"].replace(tzinfo=timezone.utc)
    return Quote(**doc)


@router.get("", response_model=list[Quote])
async def list_quotes(user: dict = Depends(require_user)):
    rows = await db.quotes.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return [quote_from_doc(row) for row in rows]


@router.post("", response_model=Quote)
async def create_quote(payload: QuoteCreate, user: dict = Depends(require_user)):
    book = await db.books.find_one({"id": payload.book_id, "user_id": user["user_id"]}, {"_id": 0})
    if not book:
        raise HTTPException(status_code=404, detail="Livro não encontrado")
    quote = Quote(id=str(uuid.uuid4()), user_id=user["user_id"], book_id=payload.book_id, book_title=book["title"], text=payload.text, page=payload.page, tags=payload.tags)
    await db.quotes.insert_one(quote.model_dump())
    return quote


@router.patch("/{quote_id}", response_model=Quote)
async def update_quote(quote_id: str, payload: QuoteUpdate, user: dict = Depends(require_user)):
    row = await db.quotes.find_one({"id": quote_id, "user_id": user["user_id"]}, {"_id": 0})
    if not row:
        raise HTTPException(status_code=404, detail="Citação não encontrada")
    row.update(payload.model_dump(exclude_unset=True))
    await db.quotes.replace_one({"id": quote_id, "user_id": user["user_id"]}, row)
    return quote_from_doc(row)


@router.delete("/{quote_id}", status_code=204)
async def delete_quote(quote_id: str, user: dict = Depends(require_user)):
    result = await db.quotes.delete_one({"id": quote_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Citação não encontrada")