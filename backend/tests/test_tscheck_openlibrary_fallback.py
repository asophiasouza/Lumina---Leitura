"""Criterion: Open Library automatic fallback when Google fails.

The acceptance matrix calls for monkeypatching `google_request` in routers/books.py
to simulate a Google outage, then asserting the search endpoint falls back to
Open Library. We invoke the router's own async handler function directly (not the
FastAPI app, not the DB) with a monkeypatched google_request, exactly as specified
in the briefing's own suggested approach, and hit the REAL Open Library API for the
fallback to confirm end-to-end provider/fallback shape and cover_url construction.
"""
import httpx
import pytest

from routers import books as books_router


class _FakeUser(dict):
    pass


@pytest.mark.asyncio
async def test_search_falls_back_to_openlibrary_when_google_fails(monkeypatch):
    async def boom(path: str = "", params=None):
        request = httpx.Request("GET", "https://www.googleapis.com/books/v1/volumes")
        response = httpx.Response(403, request=request)
        raise httpx.HTTPStatusError("forced google outage", request=request, response=response)

    monkeypatch.setattr(books_router, "google_request", boom)

    result = await books_router.search_google_books(q="harry potter", user={"user_id": "tscheck-fallback-user"})

    assert result.provider == "openlibrary"
    assert result.fallback is True
    assert len(result.items) > 0
    first = result.items[0]
    assert first.title
    assert first.author
    if first.cover_url:
        assert "covers.openlibrary.org" in first.cover_url
