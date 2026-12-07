from datetime import datetime, timezone
from fastapi import APIRouter, Depends

from clerk_auth import require_user
from lib.dates import today_iso
from lib.db import db
from models.challenges import Challenge, ChallengeUpdate

router = APIRouter(prefix="/challenges", tags=["challenges"])


def challenge_from_doc(doc: dict) -> Challenge:
    doc.pop("_id", None)
    for key in ("created_at", "updated_at"):
        if isinstance(doc.get(key), datetime) and doc[key].tzinfo is None:
            doc[key] = doc[key].replace(tzinfo=timezone.utc)
    return Challenge(**doc)


@router.get("/current", response_model=Challenge)
async def current_challenge(user: dict = Depends(require_user)):
    month = today_iso()[:7]
    row = await db.challenges.find_one({"user_id": user["user_id"], "month": month}, {"_id": 0})
    if not row:
        now = datetime.now(timezone.utc)
        row = Challenge(id=f"{user['user_id']}-{month}", user_id=user["user_id"], month=month, theme="Literatura latino-americana", target_pages=800, accent="#E05A47", created_at=now, updated_at=now).model_dump()
        await db.challenges.insert_one(row)
    books = await db.books.find({"user_id": user["user_id"], "status": "finished", "updated_at": {"$gte": datetime.fromisoformat(f"{month}-01T00:00:00+00:00")}}, {"pages": 1, "_id": 0}).to_list(200)
    pages_read = sum(int(book.get("pages") or 0) for book in books)
    if row.get("pages_read") != pages_read:
        row["pages_read"] = pages_read
        await db.challenges.update_one({"id": row["id"]}, {"$set": {"pages_read": pages_read, "updated_at": datetime.now(timezone.utc)}})
    return challenge_from_doc(row)


@router.patch("/current", response_model=Challenge)
async def update_challenge(payload: ChallengeUpdate, user: dict = Depends(require_user)):
    month = today_iso()[:7]
    await current_challenge(user)
    data = {**payload.model_dump(), "updated_at": datetime.now(timezone.utc)}
    await db.challenges.update_one({"user_id": user["user_id"], "month": month}, {"$set": data})
    row = await db.challenges.find_one({"user_id": user["user_id"], "month": month}, {"_id": 0})
    return challenge_from_doc(row)