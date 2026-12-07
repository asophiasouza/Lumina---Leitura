"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)

# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "status_checks": [IndexModel([("timestamp", DESCENDING)], name="timestamp_desc")],
    "books": [
        IndexModel([("user_id", ASCENDING), ("updated_at", DESCENDING)], name="books_user_updated"),
        IndexModel([("user_id", ASCENDING), ("status", ASCENDING)], name="books_user_status"),
        IndexModel([("id", ASCENDING), ("user_id", ASCENDING)], name="books_id_user", unique=True),
    ],
    "quotes": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="quotes_user_created")],
    "challenges": [IndexModel([("user_id", ASCENDING), ("month", ASCENDING)], name="challenge_user_month", unique=True)],
    "challenge_themes": [IndexModel([("user_id", ASCENDING), ("created_at", ASCENDING)], name="themes_user_created"), IndexModel([("id", ASCENDING)], name="themes_id", unique=True)],
    "challenge_prefs": [IndexModel([("user_id", ASCENDING)], name="prefs_user", unique=True)],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
